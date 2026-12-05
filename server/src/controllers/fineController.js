import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { withTransaction } from '../utils/db.js';
import { todayStr } from '../utils/dates.js';
import { driverOf } from '../utils/driverLookup.js';
import { notifyRole, notifyUser } from '../utils/notify.js';
import { publicPath, removeFile } from '../middleware/upload.js';
import { checkBudget } from '../services/budgetService.js';

const BASE = `
  SELECT f.*, v.plate_number, v.make, v.model, u.full_name AS driver_name
  FROM traffic_fines f
  JOIN vehicles v ON v.id = f.vehicle_id
  LEFT JOIN drivers d ON d.id = f.driver_id
  LEFT JOIN users u ON u.id = d.user_id`;

const COUNT = `
  SELECT COUNT(*) AS total
  FROM traffic_fines f
  JOIN vehicles v ON v.id = f.vehicle_id
  LEFT JOIN drivers d ON d.id = f.driver_id
  LEFT JOIN users u ON u.id = d.user_id`;

export async function resolveDriver(conn, vehicleId, fineDate) {
  const [trip] = await conn.query(
    `SELECT driver_id FROM trips
     WHERE vehicle_id = ? AND status IN ('in_progress', 'completed') AND start_time IS NOT NULL
       AND start_time <= ? AND (end_time IS NULL OR end_time >= ?)
     ORDER BY id DESC LIMIT 1`,
    [vehicleId, fineDate, fineDate]
  );
  if (trip.length) return { driver_id: trip[0].driver_id, source: 'trip' };

  const [request] = await conn.query(
    `SELECT driver_id FROM trip_requests
     WHERE vehicle_id = ? AND driver_id IS NOT NULL AND status IN ('assigned', 'in_progress', 'completed')
       AND ? BETWEEN TIMESTAMP(trip_date, departure_time) AND TIMESTAMP(return_date, COALESCE(return_time, '23:59:59'))
     ORDER BY id DESC LIMIT 1`,
    [vehicleId, fineDate]
  );
  if (request.length) return { driver_id: request[0].driver_id, source: 'assignment' };

  const [assigned] = await conn.query('SELECT id FROM drivers WHERE assigned_vehicle_id = ? LIMIT 1', [vehicleId]);
  if (assigned.length) return { driver_id: assigned[0].id, source: 'vehicle' };
  return { driver_id: null, source: null };
}

async function departmentFor(conn, vehicleId, driverId) {
  const [[v]] = await conn.query('SELECT department_id FROM vehicles WHERE id = ?', [vehicleId]);
  if (v?.department_id) return v.department_id;
  if (!driverId) return null;
  const [[u]] = await conn.query('SELECT u.department_id FROM drivers d JOIN users u ON u.id = d.user_id WHERE d.id = ?', [driverId]);
  return u?.department_id ?? null;
}

async function notifyDriver(conn, driverId, payload) {
  if (!driverId) return;
  const [[d]] = await conn.query('SELECT user_id FROM drivers WHERE id = ?', [driverId]);
  if (d) await notifyUser(d.user_id, payload, conn);
}

function parseDate(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw httpError(422, 'errors.validation');
  if (d.getTime() > Date.now() + 5 * 60 * 1000) throw httpError(400, 'errors.futureDate');
  return d;
}

export const resolveForForm = asyncHandler(async (req, res) => {
  const when = parseDate(req.query.fine_date);
  const result = await resolveDriver(pool, Number(req.query.vehicle_id), when);
  let driverName = null;
  if (result.driver_id) {
    const [[row]] = await pool.query('SELECT u.full_name FROM drivers d JOIN users u ON u.id = d.user_id WHERE d.id = ?', [result.driver_id]);
    driverName = row?.full_name ?? null;
  }
  res.json({ ...result, driver_name: driverName });
});

export const listFines = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, status, vehicle_id, driver_id, from, to } = req.query;
  const where = [];
  const params = [];

  if (req.user.role === 'driver') {
    const driver = await driverOf(req.user.id);
    where.push('f.driver_id = ?');
    params.push(driver.id);
  } else if (driver_id) {
    where.push('f.driver_id = ?');
    params.push(driver_id);
  }
  if (q) {
    where.push('(v.plate_number LIKE ? OR f.location LIKE ? OR f.description LIKE ? OR u.full_name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (status) { where.push('f.status = ?'); params.push(status); }
  if (vehicle_id) { where.push('f.vehicle_id = ?'); params.push(vehicle_id); }
  if (from) { where.push('f.fine_date >= ?'); params.push(`${from} 00:00:00`); }
  if (to) { where.push('f.fine_date <= ?'); params.push(`${to} 23:59:59`); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`${COUNT} ${w}`, params);
  const [rows] = await pool.query(`${BASE} ${w} ORDER BY f.fine_date DESC, f.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  res.json(paged(rows, Number(total), { page, limit }));
});

export const fineStats = asyncHandler(async (req, res) => {
  const [rows] = await pool.query('SELECT status, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS amount FROM traffic_fines GROUP BY status');
  const byStatus = {};
  rows.forEach((r) => { byStatus[r.status] = { count: Number(r.count), amount: Number(r.amount) }; });
  res.json({ byStatus });
});

export const getFine = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query(`${BASE} WHERE f.id = ?`, [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  if (req.user.role === 'driver') {
    const driver = await driverOf(req.user.id);
    if (rows[0].driver_id !== driver.id) throw httpError(404, 'errors.notFound');
  }
  res.json({ fine: rows[0] });
});

export const createFine = asyncHandler(async (req, res) => {
  const b = req.body;
  const receipt = publicPath('fines', req.file);

  try {
    const when = parseDate(b.fine_date);
    const vehicleId = Number(b.vehicle_id);

    const created = await withTransaction(async (conn) => {
      const [[vehicle]] = await conn.query('SELECT id, plate_number FROM vehicles WHERE id = ?', [vehicleId]);
      if (!vehicle) throw httpError(404, 'errors.notFound');

      const resolved = b.driver_id ? { driver_id: Number(b.driver_id), source: 'manual' } : await resolveDriver(conn, vehicleId, when);
      const [ins] = await conn.query(
        `INSERT INTO traffic_fines (vehicle_id, driver_id, fine_date, location, description, amount, receipt, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [vehicleId, resolved.driver_id, when, b.location || null, b.description || null, b.amount, receipt, req.user.id]
      );
      await notifyDriver(conn, resolved.driver_id, {
        title: 'notif.fineIssued', message: 'notif.fineIssuedMsg', type: 'warning', link: '/fines',
        params: { plate: vehicle.plate_number, amount: Number(b.amount) },
      });
      return { id: ins.insertId, driver_id: resolved.driver_id, source: resolved.source };
    });

    res.locals.audit = {
      action: 'CREATE', entity: 'traffic_fine', entityId: created.id,
      newValues: { vehicle_id: vehicleId, driver_id: created.driver_id, amount: Number(b.amount), source: created.source },
    };
    res.status(201).json(created);
  } catch (err) {
    removeFile(receipt);
    throw err;
  }
});

export const updateFine = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM traffic_fines WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  const old = rows[0];
  if (old.status === 'paid') throw httpError(409, 'errors.invalidState');
  const b = req.body;
  const when = parseDate(b.fine_date);

  await pool.query(
    `UPDATE traffic_fines
     SET vehicle_id = ?, driver_id = ?, fine_date = ?, location = ?, description = ?, amount = ? WHERE id = ?`,
    [b.vehicle_id, b.driver_id ? Number(b.driver_id) : null, when, b.location || null, b.description || null, b.amount, id]
  );
  res.locals.audit = {
    action: 'UPDATE', entity: 'traffic_fine', entityId: id,
    oldValues: { vehicle_id: old.vehicle_id, driver_id: old.driver_id, amount: old.amount },
    newValues: { vehicle_id: Number(b.vehicle_id), driver_id: b.driver_id ? Number(b.driver_id) : null, amount: Number(b.amount) },
  };
  res.json({ message: 'ok' });
});

export const setFineStatus = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const status = req.body.status;
  const receipt = publicPath('fines', req.file);

  try {
    const old = await withTransaction(async (conn) => {
      const [[fine]] = await conn.query('SELECT * FROM traffic_fines WHERE id = ? FOR UPDATE', [id]);
      if (!fine) throw httpError(404, 'errors.notFound');
      if (fine.status === status) throw httpError(409, 'errors.invalidState');

      await conn.query('UPDATE traffic_fines SET status = ?, receipt = COALESCE(?, receipt) WHERE id = ?', [status, receipt, id]);

      if (status === 'paid') {
        const departmentId = await departmentFor(conn, fine.vehicle_id, fine.driver_id);
        await conn.query(
          `INSERT INTO expenses (department_id, vehicle_id, category, amount, reference_type, reference_id, description, expense_date, created_by)
           VALUES (?, ?, 'other', ?, 'traffic_fine', ?, ?, ?, ?)`,
          [departmentId, fine.vehicle_id, fine.amount, id, `Traffic fine #${id}`, todayStr(), req.user.id]
        );
        await checkBudget(conn, departmentId);
      } else if (fine.status === 'paid') {
        await conn.query("DELETE FROM expenses WHERE reference_type = 'traffic_fine' AND reference_id = ?", [id]);
      }
      return fine;
    });
    if (receipt && old.receipt) removeFile(old.receipt);

    res.locals.audit = { action: 'UPDATE', entity: 'traffic_fine', entityId: id, oldValues: { status: old.status }, newValues: { status } };
    res.json({ message: 'ok' });
  } catch (err) {
    removeFile(receipt);
    throw err;
  }
});

export const disputeFine = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const driver = await driverOf(req.user.id);

  await withTransaction(async (conn) => {
    const [[fine]] = await conn.query('SELECT * FROM traffic_fines WHERE id = ? FOR UPDATE', [id]);
    if (!fine || fine.driver_id !== driver.id) throw httpError(404, 'errors.notFound');
    if (fine.status !== 'unpaid') throw httpError(409, 'errors.invalidState');

    await conn.query("UPDATE traffic_fines SET status = 'disputed' WHERE id = ?", [id]);
    await notifyRole('fleet_manager', {
      title: 'notif.fineDisputed', message: 'notif.fineDisputedMsg', type: 'warning', link: '/fines',
      params: { driver: req.user.full_name, amount: Number(fine.amount), reason: req.body.reason || '' },
    }, conn);
  });

  res.locals.audit = {
    action: 'UPDATE', entity: 'traffic_fine', entityId: id,
    oldValues: { status: 'unpaid' }, newValues: { status: 'disputed', reason: req.body.reason || null },
  };
  res.json({ message: 'ok' });
});

export const deleteFine = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM traffic_fines WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await withTransaction(async (conn) => {
    await conn.query("DELETE FROM expenses WHERE reference_type = 'traffic_fine' AND reference_id = ?", [id]);
    await conn.query('DELETE FROM traffic_fines WHERE id = ?', [id]);
  });
  removeFile(rows[0].receipt);

  res.locals.audit = {
    action: 'DELETE', entity: 'traffic_fine', entityId: id,
    oldValues: { vehicle_id: rows[0].vehicle_id, driver_id: rows[0].driver_id, amount: rows[0].amount, status: rows[0].status },
  };
  res.json({ message: 'ok' });
});