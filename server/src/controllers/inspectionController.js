import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { withTransaction } from '../utils/db.js';
import { tempNumber, formatNumber } from '../utils/numbering.js';
import { notifyRole, notifyUser } from '../utils/notify.js';
import { publicPath, removeFile } from '../middleware/upload.js';
import { driverOf } from '../utils/driverLookup.js';
import { CHECKLIST, CHECKLIST_KEYS, CRITICAL_KEYS } from '../utils/inspection.js';

const BASE = `
  SELECT i.*, v.plate_number, v.make, v.model, u.full_name AS driver_name,
         (SELECT COUNT(*) FROM inspection_items ii WHERE ii.inspection_id = i.id AND ii.result = 'problem') AS problem_count
  FROM inspections i
  JOIN vehicles v ON v.id = i.vehicle_id
  LEFT JOIN drivers d ON d.id = i.driver_id
  LEFT JOIN users u ON u.id = d.user_id`;

function parseItems(raw) {
  let items = raw;
  if (typeof raw === 'string') {
    try {
      items = JSON.parse(raw);
    } catch {
      throw httpError(422, 'errors.validation');
    }
  }
  if (!Array.isArray(items) || items.length !== CHECKLIST.length) throw httpError(422, 'errors.validation');

  const seen = new Set();
  for (const it of items) {
    if (!it || !CHECKLIST_KEYS.has(it.key) || seen.has(it.key) || !['ok', 'problem'].includes(it.result)) {
      throw httpError(422, 'errors.validation');
    }
    seen.add(it.key);
  }
  return items;
}

async function blockVehicle(conn, { vehicleId, reporterUserId, failed }) {
  await conn.query("UPDATE vehicles SET status = 'under_maintenance' WHERE id = ?", [vehicleId]);
  const [[vehicle]] = await conn.query('SELECT plate_number FROM vehicles WHERE id = ?', [vehicleId]);

  const [pending] = await conn.query(
    `SELECT tr.id, tr.request_no, tr.requester_id, dr.user_id AS driver_user_id
     FROM trip_requests tr LEFT JOIN drivers dr ON dr.id = tr.driver_id
     WHERE tr.vehicle_id = ? AND tr.status = 'assigned' FOR UPDATE`,
    [vehicleId]
  );
  for (const p of pending) {
    await conn.query(
      "UPDATE trip_requests SET status = 'pending_fleet_manager', vehicle_id = NULL, driver_id = NULL WHERE id = ?",
      [p.id]
    );
    await conn.query("DELETE FROM trips WHERE request_id = ? AND status = 'scheduled'", [p.id]);
    await conn.query(
      `INSERT INTO trip_approvals (request_id, stage, decision, approver_id, comment)
       VALUES (?, 'fleet_manager', 'rejected', NULL, 'timeline.vehicleFailed')`,
      [p.id]
    );
    const params = { request_no: p.request_no, plate: vehicle.plate_number };
    await notifyUser(p.requester_id, {
      title: 'notif.assignmentBlocked', message: 'notif.assignmentBlockedMsg', type: 'warning',
      link: `/trip-requests/${p.id}`, params,
    }, conn);
    if (p.driver_user_id) {
      await notifyUser(p.driver_user_id, {
        title: 'notif.assignmentBlocked', message: 'notif.assignmentBlockedMsg', type: 'warning', link: '/trips', params,
      }, conn);
    }
  }

  const [wo] = await conn.query(
    `INSERT INTO work_orders (wo_no, vehicle_id, reported_by, order_type, title, description, status, priority)
     VALUES (?, ?, ?, 'corrective', ?, ?, 'reported', 'urgent')`,
    [
      tempNumber(), vehicleId, reporterUserId,
      `Critical inspection failure: ${failed.join(', ')}`,
      `Vehicle ${vehicle.plate_number} failed critical inspection items: ${failed.join(', ')}.`,
    ]
  );
  await conn.query('UPDATE work_orders SET wo_no = ? WHERE id = ?', [formatNumber('WO', wo.insertId), wo.insertId]);

  const payload = {
    title: 'notif.criticalFailure', message: 'notif.criticalFailureMsg', type: 'danger',
    link: `/maintenance/${wo.insertId}`, params: { plate: vehicle.plate_number, items: failed.join(', ') },
  };
  await notifyRole('fleet_manager', payload, conn);
  await notifyRole('mechanic', payload, conn);
  return wo.insertId;
}

export const getChecklist = asyncHandler(async (req, res) => {
  res.json({ data: CHECKLIST });
});

export const createInspection = asyncHandler(async (req, res) => {
  const files = Array.isArray(req.files) ? req.files : [];
  const cleanup = () => files.forEach((f) => removeFile(publicPath('inspections', f)));

  try {
    const b = req.body;
    const items = parseItems(b.items);
    const driver = await driverOf(req.user.id);
    const type = b.inspection_type;

    let vehicleId;
    let tripId = b.trip_id ? Number(b.trip_id) : null;

    if (tripId) {
      const [t] = await pool.query('SELECT id, vehicle_id, driver_id FROM trips WHERE id = ?', [tripId]);
      if (!t.length || t[0].driver_id !== driver.id) throw httpError(403, 'errors.forbidden');
      vehicleId = t[0].vehicle_id;
      const [dup] = await pool.query('SELECT id FROM inspections WHERE trip_id = ? AND inspection_type = ?', [tripId, type]);
      if (dup.length) throw httpError(409, 'errors.inspectionExists');
    } else {
      vehicleId = Number(b.vehicle_id);
      if (!vehicleId || vehicleId !== driver.assigned_vehicle_id) throw httpError(403, 'errors.forbidden');
    }

    const failed = items.filter((i) => i.result === 'problem' && CRITICAL_KEYS.has(i.key)).map((i) => i.key);
    const hasCritical = failed.length > 0;

    const result = await withTransaction(async (conn) => {
      const [ins] = await conn.query(
        `INSERT INTO inspections (vehicle_id, driver_id, trip_id, inspection_type, odometer, has_critical_failure, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [vehicleId, driver.id, tripId, type, b.odometer || null, hasCritical ? 1 : 0, b.notes || null]
      );

      for (const it of items) {
        const photo = files.find((f) => f.fieldname === `photo_${it.key}`);
        await conn.query(
          'INSERT INTO inspection_items (inspection_id, item_key, is_critical, result, note, photo) VALUES (?, ?, ?, ?, ?, ?)',
          [ins.insertId, it.key, CRITICAL_KEYS.has(it.key) ? 1 : 0, it.result, it.note ? String(it.note).slice(0, 255) : null, publicPath('inspections', photo)]
        );
      }

      let workOrderId = null;
      if (hasCritical) workOrderId = await blockVehicle(conn, { vehicleId, reporterUserId: req.user.id, failed });
      return { id: ins.insertId, workOrderId };
    });

    res.locals.audit = {
      action: 'CREATE', entity: 'inspection', entityId: result.id,
      newValues: { vehicle_id: vehicleId, trip_id: tripId, inspection_type: type, has_critical_failure: hasCritical, failed },
    };
    res.status(201).json({ id: result.id, has_critical_failure: hasCritical, failed_items: failed, work_order_id: result.workOrderId });
  } catch (err) {
    cleanup();
    throw err;
  }
});

export const listInspections = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, vehicle_id, inspection_type, critical, from, to } = req.query;
  const where = [];
  const params = [];

  if (req.user.role === 'driver') {
    const driver = await driverOf(req.user.id);
    where.push('i.driver_id = ?');
    params.push(driver.id);
  }
  if (q) {
    where.push('(v.plate_number LIKE ? OR u.full_name LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  if (vehicle_id) { where.push('i.vehicle_id = ?'); params.push(vehicle_id); }
  if (inspection_type) { where.push('i.inspection_type = ?'); params.push(inspection_type); }
  if (critical === '1') where.push('i.has_critical_failure = 1');
  if (from) { where.push('i.created_at >= ?'); params.push(`${from} 00:00:00`); }
  if (to) { where.push('i.created_at <= ?'); params.push(`${to} 23:59:59`); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM inspections i JOIN vehicles v ON v.id = i.vehicle_id
     LEFT JOIN drivers d ON d.id = i.driver_id LEFT JOIN users u ON u.id = d.user_id ${w}`,
    params
  );
  const [rows] = await pool.query(`${BASE} ${w} ORDER BY i.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  res.json(paged(rows.map((r) => ({ ...r, has_critical_failure: !!r.has_critical_failure })), Number(total), { page, limit }));
});

export const getInspection = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query(`${BASE} WHERE i.id = ?`, [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  if (req.user.role === 'driver') {
    const driver = await driverOf(req.user.id);
    if (rows[0].driver_id !== driver.id) throw httpError(404, 'errors.notFound');
  }

  const [items] = await pool.query('SELECT * FROM inspection_items WHERE inspection_id = ? ORDER BY id', [id]);
  res.json({
    inspection: { ...rows[0], has_critical_failure: !!rows[0].has_critical_failure },
    items: items.map((i) => ({ ...i, is_critical: !!i.is_critical })),
  });
});

export const deleteInspection = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM inspections WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  const [items] = await pool.query('SELECT photo FROM inspection_items WHERE inspection_id = ?', [id]);

  await pool.query('DELETE FROM inspections WHERE id = ?', [id]);
  items.forEach((i) => removeFile(i.photo));

  res.locals.audit = {
    action: 'DELETE', entity: 'inspection', entityId: id,
    oldValues: { vehicle_id: rows[0].vehicle_id, inspection_type: rows[0].inspection_type, has_critical_failure: !!rows[0].has_critical_failure },
  };
  res.json({ message: 'ok' });
});