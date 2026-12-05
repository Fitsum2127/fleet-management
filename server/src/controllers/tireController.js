import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { withTransaction } from '../utils/db.js';
import { num } from '../utils/values.js';
import { tireState } from '../services/lifecycleService.js';

const BASE = `
  SELECT t.*, v.plate_number, v.current_odometer AS vehicle_odometer
  FROM tires t LEFT JOIN vehicles v ON v.id = t.vehicle_id`;

const addHistory = (conn, { tireId, vehicleId, position, action, odometer, userId }) =>
  conn.query(
    'INSERT INTO tire_history (tire_id, vehicle_id, position, action, odometer, created_by) VALUES (?, ?, ?, ?, ?, ?)',
    [tireId, vehicleId, position, action, odometer, userId]
  );

export const listTires = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, status, vehicle_id, position, alert } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(t.serial_number LIKE ? OR t.brand LIKE ? OR v.plate_number LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (status) { where.push('t.status = ?'); params.push(status); }
  if (vehicle_id) { where.push('t.vehicle_id = ?'); params.push(vehicle_id); }
  if (position) { where.push('t.position = ?'); params.push(position); }

  const [rows] = await pool.query(`${BASE} ${whereClause(where)} ORDER BY t.id DESC`, params);
  let list = rows.map(tireState);
  if (alert === 'rotation') list = list.filter((t) => t.rotation_due);
  if (alert === 'replace') list = list.filter((t) => t.replace_recommended);

  res.json(paged(list.slice(offset, offset + limit), list.length, { page, limit }));
});

export const tireStats = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(BASE);
  const list = rows.map(tireState);
  const byStatus = { in_stock: 0, mounted: 0, worn: 0, disposed: 0 };
  list.forEach((t) => { byStatus[t.status] += 1; });
  res.json({
    total: list.length,
    byStatus,
    rotationDue: list.filter((t) => t.rotation_due).length,
    replaceRecommended: list.filter((t) => t.replace_recommended).length,
  });
});

export const getTire = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query(`${BASE} WHERE t.id = ?`, [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  const [history] = await pool.query(
    `SELECT h.*, v.plate_number, u.full_name AS user_name
     FROM tire_history h
     LEFT JOIN vehicles v ON v.id = h.vehicle_id
     LEFT JOIN users u ON u.id = h.created_by
     WHERE h.tire_id = ? ORDER BY h.id DESC`,
    [id]
  );
  res.json({ tire: tireState(rows[0]), history });
});

export const createTire = asyncHandler(async (req, res) => {
  const b = req.body;
  const [r] = await pool.query(
    `INSERT INTO tires (serial_number, brand, size, purchase_date, cost, km_traveled, tread_depth_mm)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      b.serial_number.trim(), b.brand || null, b.size || null, b.purchase_date || null,
      num(b.cost, 0), num(b.km_traveled, 0), b.tread_depth_mm === undefined || b.tread_depth_mm === '' ? null : Number(b.tread_depth_mm),
    ]
  );
  res.locals.audit = {
    action: 'CREATE', entity: 'tire', entityId: r.insertId,
    newValues: { serial_number: b.serial_number, brand: b.brand || null, size: b.size || null },
  };
  res.status(201).json({ id: r.insertId });
});

export const updateTire = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body;
  const [rows] = await pool.query('SELECT * FROM tires WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  const old = rows[0];

  await pool.query(
    'UPDATE tires SET serial_number = ?, brand = ?, size = ?, purchase_date = ?, cost = ?, tread_depth_mm = ? WHERE id = ?',
    [
      b.serial_number.trim(), b.brand || null, b.size || null, b.purchase_date || null, num(b.cost, Number(old.cost)),
      b.tread_depth_mm === undefined || b.tread_depth_mm === '' ? null : Number(b.tread_depth_mm), id,
    ]
  );
  res.locals.audit = {
    action: 'UPDATE', entity: 'tire', entityId: id,
    oldValues: { serial_number: old.serial_number, brand: old.brand, tread_depth_mm: old.tread_depth_mm },
    newValues: { serial_number: b.serial_number, brand: b.brand || null, tread_depth_mm: b.tread_depth_mm ?? null },
  };
  res.json({ message: 'ok' });
});

export const mountTire = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { vehicle_id, position } = req.body;

  await withTransaction(async (conn) => {
    const [[tire]] = await conn.query('SELECT * FROM tires WHERE id = ? FOR UPDATE', [id]);
    if (!tire) throw httpError(404, 'errors.notFound');
    if (tire.status !== 'in_stock') throw httpError(409, 'errors.invalidState');

    const [[vehicle]] = await conn.query('SELECT id, current_odometer FROM vehicles WHERE id = ? FOR UPDATE', [vehicle_id]);
    if (!vehicle) throw httpError(404, 'errors.notFound');

    const [taken] = await conn.query(
      "SELECT id FROM tires WHERE vehicle_id = ? AND position = ? AND status = 'mounted' LIMIT 1",
      [vehicle.id, position]
    );
    if (taken.length) throw httpError(409, 'errors.positionTaken');

    const odo = num(req.body.odometer, Number(vehicle.current_odometer));
    if (odo < Number(vehicle.current_odometer)) throw httpError(400, 'errors.odometerLower');

    await conn.query(
      "UPDATE tires SET vehicle_id = ?, position = ?, mounted_odometer = ?, last_rotation_km = ?, status = 'mounted' WHERE id = ?",
      [vehicle.id, position, odo, odo, id]
    );
    await conn.query('UPDATE vehicles SET current_odometer = GREATEST(current_odometer, ?) WHERE id = ?', [odo, vehicle.id]);
    await addHistory(conn, { tireId: id, vehicleId: vehicle.id, position, action: 'mount', odometer: odo, userId: req.user.id });
  });

  res.locals.audit = {
    action: 'UPDATE', entity: 'tire', entityId: id,
    oldValues: { status: 'in_stock' }, newValues: { status: 'mounted', vehicle_id: Number(vehicle_id), position },
  };
  res.json({ message: 'ok' });
});

export const unmountTire = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const worn = req.body.condition === 'worn';

  const old = await withTransaction(async (conn) => {
    const [[tire]] = await conn.query('SELECT * FROM tires WHERE id = ? FOR UPDATE', [id]);
    if (!tire) throw httpError(404, 'errors.notFound');
    if (tire.status !== 'mounted') throw httpError(409, 'errors.invalidState');

    const [[vehicle]] = await conn.query('SELECT id, current_odometer FROM vehicles WHERE id = ? FOR UPDATE', [tire.vehicle_id]);
    const odo = num(req.body.odometer, Number(vehicle.current_odometer));
    if (odo < Number(tire.mounted_odometer ?? 0)) throw httpError(400, 'errors.odometerLower');

    const total = Number(tire.km_traveled) + (odo - Number(tire.mounted_odometer ?? odo));
    await conn.query(
      `UPDATE tires
       SET km_traveled = ?, vehicle_id = NULL, position = NULL, mounted_odometer = NULL, last_rotation_km = 0, status = ?
       WHERE id = ?`,
      [total, worn ? 'worn' : 'in_stock', id]
    );
    await conn.query('UPDATE vehicles SET current_odometer = GREATEST(current_odometer, ?) WHERE id = ?', [odo, vehicle.id]);
    await addHistory(conn, { tireId: id, vehicleId: tire.vehicle_id, position: tire.position, action: 'unmount', odometer: odo, userId: req.user.id });
    return { vehicle_id: tire.vehicle_id, position: tire.position, km: total };
  });

  res.locals.audit = {
    action: 'UPDATE', entity: 'tire', entityId: id,
    oldValues: { status: 'mounted', vehicle_id: old.vehicle_id, position: old.position },
    newValues: { status: worn ? 'worn' : 'in_stock', km_traveled: old.km },
  };
  res.json({ message: 'ok' });
});

export const rotateTire = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const newPosition = req.body.position;

  const info = await withTransaction(async (conn) => {
    const [[tire]] = await conn.query('SELECT * FROM tires WHERE id = ? FOR UPDATE', [id]);
    if (!tire) throw httpError(404, 'errors.notFound');
    if (tire.status !== 'mounted') throw httpError(409, 'errors.invalidState');
    if (tire.position === newPosition) throw httpError(400, 'errors.validation');

    const [[vehicle]] = await conn.query('SELECT id, current_odometer FROM vehicles WHERE id = ? FOR UPDATE', [tire.vehicle_id]);
    const odo = Number(vehicle.current_odometer);

    const [others] = await conn.query(
      "SELECT * FROM tires WHERE vehicle_id = ? AND position = ? AND status = 'mounted' AND id <> ? FOR UPDATE",
      [vehicle.id, newPosition, id]
    );
    const other = others[0] || null;
    if (other) {
      await conn.query('UPDATE tires SET position = ?, last_rotation_km = ? WHERE id = ?', [tire.position, odo, other.id]);
      await addHistory(conn, { tireId: other.id, vehicleId: vehicle.id, position: tire.position, action: 'rotate', odometer: odo, userId: req.user.id });
    }
    await conn.query('UPDATE tires SET position = ?, last_rotation_km = ? WHERE id = ?', [newPosition, odo, id]);
    await addHistory(conn, { tireId: id, vehicleId: vehicle.id, position: newPosition, action: 'rotate', odometer: odo, userId: req.user.id });
    return { from: tire.position, swapped_with: other ? other.id : null };
  });

  res.locals.audit = {
    action: 'UPDATE', entity: 'tire', entityId: id,
    oldValues: { position: info.from }, newValues: { position: newPosition, swapped_with: info.swapped_with },
  };
  res.json(info);
});

export const setTireStatus = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT status FROM tires WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  if (rows[0].status === 'mounted') throw httpError(409, 'errors.invalidState');

  await pool.query('UPDATE tires SET status = ? WHERE id = ?', [req.body.status, id]);
  res.locals.audit = {
    action: 'UPDATE', entity: 'tire', entityId: id,
    oldValues: { status: rows[0].status }, newValues: { status: req.body.status },
  };
  res.json({ message: 'ok' });
});

export const deleteTire = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM tires WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  if (rows[0].status === 'mounted') throw httpError(409, 'errors.invalidState');

  await pool.query('DELETE FROM tires WHERE id = ?', [id]);
  res.locals.audit = {
    action: 'DELETE', entity: 'tire', entityId: id,
    oldValues: { serial_number: rows[0].serial_number, brand: rows[0].brand, status: rows[0].status },
  };
  res.json({ message: 'ok' });
});