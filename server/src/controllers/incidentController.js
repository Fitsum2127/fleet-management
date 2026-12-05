import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { withTransaction } from '../utils/db.js';
import { notifyRole } from '../utils/notify.js';
import { publicPath, removeFile } from '../middleware/upload.js';
import { driverOf } from '../utils/driverLookup.js';
import { assertDriverVehicle } from '../utils/driverVehicle.js';

const MAX_PHOTOS = 8;
const TYPE = { minor: 'info', moderate: 'warning', severe: 'danger' };

const BASE = `
  SELECT i.*, v.plate_number, v.make, v.model, u.full_name AS driver_name, ru.full_name AS reported_by_name,
         (SELECT COUNT(*) FROM insurance_claims c WHERE c.incident_id = i.id) AS claim_count
  FROM incidents i
  JOIN vehicles v ON v.id = i.vehicle_id
  LEFT JOIN drivers d ON d.id = i.driver_id
  LEFT JOIN users u ON u.id = d.user_id
  LEFT JOIN users ru ON ru.id = i.reported_by`;

const COUNT = `
  SELECT COUNT(*) AS total
  FROM incidents i
  JOIN vehicles v ON v.id = i.vehicle_id
  LEFT JOIN drivers d ON d.id = i.driver_id
  LEFT JOIN users u ON u.id = d.user_id`;

function parsePhotos(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try {
      const v = JSON.parse(value);
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  }
  return [];
}

const decorate = (i) => ({ ...i, photos: parsePhotos(i.photos), claim_count: Number(i.claim_count) });

function checkWhen(value) {
  const when = new Date(value);
  if (Number.isNaN(when.getTime())) throw httpError(422, 'errors.validation');
  if (when.getTime() > Date.now() + 5 * 60 * 1000) throw httpError(400, 'errors.futureDate');
  return when;
}

export const listIncidents = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, severity, vehicle_id, driver_id, from, to } = req.query;
  const where = [];
  const params = [];

  if (req.user.role === 'driver') {
    const driver = await driverOf(req.user.id);
    where.push('i.driver_id = ?');
    params.push(driver.id);
  } else if (driver_id) {
    where.push('i.driver_id = ?');
    params.push(driver_id);
  }
  if (q) {
    where.push('(v.plate_number LIKE ? OR i.location LIKE ? OR i.police_report_no LIKE ? OR u.full_name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (severity) { where.push('i.severity = ?'); params.push(severity); }
  if (vehicle_id) { where.push('i.vehicle_id = ?'); params.push(vehicle_id); }
  if (from) { where.push('i.incident_date >= ?'); params.push(`${from} 00:00:00`); }
  if (to) { where.push('i.incident_date <= ?'); params.push(`${to} 23:59:59`); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`${COUNT} ${w}`, params);
  const [rows] = await pool.query(`${BASE} ${w} ORDER BY i.incident_date DESC, i.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  res.json(paged(rows.map(decorate), Number(total), { page, limit }));
});

export const incidentStats = asyncHandler(async (req, res) => {
  const [bySeverity] = await pool.query('SELECT severity, COUNT(*) AS count FROM incidents GROUP BY severity');
  const [monthly] = await pool.query(
    `SELECT DATE_FORMAT(incident_date, '%Y-%m') AS month, COUNT(*) AS count
     FROM incidents
     WHERE incident_date >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 11 MONTH)
     GROUP BY month ORDER BY month`
  );
  const counts = { minor: 0, moderate: 0, severe: 0 };
  bySeverity.forEach((r) => { counts[r.severity] = Number(r.count); });
  res.json({
    total: counts.minor + counts.moderate + counts.severe,
    bySeverity: counts,
    monthly: monthly.map((m) => ({ month: m.month, count: Number(m.count) })),
  });
});

export const getIncident = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query(`${BASE} WHERE i.id = ?`, [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  if (req.user.role === 'driver') {
    const driver = await driverOf(req.user.id);
    if (rows[0].driver_id !== driver.id) throw httpError(404, 'errors.notFound');
  }
  const [claims] = await pool.query(
    'SELECT id, claim_no, claim_amount, settled_amount, status, created_at FROM insurance_claims WHERE incident_id = ? ORDER BY id DESC',
    [id]
  );
  res.json({ incident: decorate(rows[0]), claims });
});

export const createIncident = asyncHandler(async (req, res) => {
  const files = Array.isArray(req.files) ? req.files : [];
  const paths = files.map((f) => publicPath('incidents', f));

  try {
    const b = req.body;
    const when = checkWhen(b.incident_date);
    const vehicleId = Number(b.vehicle_id);
    let driverId = b.driver_id ? Number(b.driver_id) : null;

    if (req.user.role === 'driver') {
      const driver = await driverOf(req.user.id);
      await assertDriverVehicle(driver, vehicleId);
      driverId = driver.id;
    }

    const created = await withTransaction(async (conn) => {
      const [[vehicle]] = await conn.query('SELECT id, plate_number FROM vehicles WHERE id = ?', [vehicleId]);
      if (!vehicle) throw httpError(404, 'errors.notFound');

      const [ins] = await conn.query(
        `INSERT INTO incidents
           (vehicle_id, driver_id, incident_date, location, police_report_no, description, severity, photos, reported_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          vehicleId, driverId, when, b.location.trim(), b.police_report_no || null, b.description.trim(),
          b.severity, paths.length ? JSON.stringify(paths) : null, req.user.id,
        ]
      );
      await notifyRole('fleet_manager', {
        title: 'notif.incidentReported', message: 'notif.incidentReportedMsg', type: TYPE[b.severity] || 'warning',
        link: `/incidents/${ins.insertId}`, params: { plate: vehicle.plate_number, severity: b.severity, location: b.location.trim() },
      }, conn);
      return ins.insertId;
    });

    res.locals.audit = {
      action: 'CREATE', entity: 'incident', entityId: created,
      newValues: { vehicle_id: vehicleId, driver_id: driverId, severity: b.severity, location: b.location, photos: paths.length },
    };
    res.status(201).json({ id: created });
  } catch (err) {
    paths.forEach((p) => removeFile(p));
    throw err;
  }
});

export const updateIncident = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const files = Array.isArray(req.files) ? req.files : [];
  const newPaths = files.map((f) => publicPath('incidents', f));

  try {
    const [rows] = await pool.query('SELECT * FROM incidents WHERE id = ?', [id]);
    if (!rows.length) throw httpError(404, 'errors.notFound');
    const old = rows[0];
    const b = req.body;
    const when = checkWhen(b.incident_date);

    const photos = [...parsePhotos(old.photos), ...newPaths];
    if (photos.length > MAX_PHOTOS) throw httpError(400, 'errors.tooManyPhotos');

    await pool.query(
      `UPDATE incidents
       SET driver_id = ?, incident_date = ?, location = ?, police_report_no = ?, description = ?, severity = ?, photos = ?
       WHERE id = ?`,
      [
        b.driver_id ? Number(b.driver_id) : null, when, b.location.trim(), b.police_report_no || null,
        b.description.trim(), b.severity, photos.length ? JSON.stringify(photos) : null, id,
      ]
    );

    res.locals.audit = {
      action: 'UPDATE', entity: 'incident', entityId: id,
      oldValues: { severity: old.severity, location: old.location, police_report_no: old.police_report_no },
      newValues: { severity: b.severity, location: b.location, police_report_no: b.police_report_no || null, photos_added: newPaths.length },
    };
    res.json({ message: 'ok' });
  } catch (err) {
    newPaths.forEach((p) => removeFile(p));
    throw err;
  }
});

export const removePhoto = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const target = String(req.body.path);

  const [rows] = await pool.query('SELECT photos FROM incidents WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  const photos = parsePhotos(rows[0].photos);
  if (!photos.includes(target)) throw httpError(404, 'errors.notFound');

  const rest = photos.filter((p) => p !== target);
  await pool.query('UPDATE incidents SET photos = ? WHERE id = ?', [rest.length ? JSON.stringify(rest) : null, id]);
  removeFile(target);

  res.locals.audit = { action: 'UPDATE', entity: 'incident', entityId: id, oldValues: { photos: photos.length }, newValues: { photos: rest.length } };
  res.json({ message: 'ok' });
});

export const deleteIncident = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM incidents WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await pool.query('DELETE FROM incidents WHERE id = ?', [id]);
  parsePhotos(rows[0].photos).forEach((p) => removeFile(p));

  res.locals.audit = {
    action: 'DELETE', entity: 'incident', entityId: id,
    oldValues: { vehicle_id: rows[0].vehicle_id, severity: rows[0].severity, location: rows[0].location },
  };
  res.json({ message: 'ok' });
});