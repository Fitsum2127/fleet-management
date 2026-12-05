import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { withTransaction } from '../utils/db.js';
import { num } from '../utils/values.js';
import { todayStr } from '../utils/dates.js';
import { batteryState } from '../services/lifecycleService.js';

const BASE = `
  SELECT b.*, v.plate_number,
         DATEDIFF(DATE_ADD(b.installed_date, INTERVAL b.replace_after_months MONTH), CURDATE()) AS days_to_replace,
         DATEDIFF(b.warranty_end, CURDATE()) AS warranty_days_left
  FROM batteries b
  LEFT JOIN vehicles v ON v.id = b.vehicle_id`;

export const listBatteries = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, status, vehicle_id, state } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(b.serial_number LIKE ? OR b.brand LIKE ? OR v.plate_number LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (status) { where.push('b.status = ?'); params.push(status); }
  if (vehicle_id) { where.push('b.vehicle_id = ?'); params.push(vehicle_id); }

  const [rows] = await pool.query(`${BASE} ${whereClause(where)} ORDER BY b.id DESC`, params);
  let list = rows.map(batteryState);
  if (state === 'replace_due') list = list.filter((b) => b.state === 'replace_due');
  if (state === 'due_soon') list = list.filter((b) => b.state === 'due_soon');
  if (state === 'warranty_expiring') list = list.filter((b) => b.warranty_expiring);

  res.json(paged(list.slice(offset, offset + limit), list.length, { page, limit }));
});

export const batteryStats = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(BASE);
  const list = rows.map(batteryState);
  const byStatus = { in_stock: 0, installed: 0, replaced: 0, disposed: 0 };
  list.forEach((b) => { byStatus[b.status] += 1; });
  res.json({
    total: list.length,
    byStatus,
    replaceDue: list.filter((b) => b.state === 'replace_due').length,
    dueSoon: list.filter((b) => b.state === 'due_soon').length,
    warrantyExpiring: list.filter((b) => b.warranty_expiring).length,
  });
});

export const getBattery = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(`${BASE} WHERE b.id = ?`, [req.params.id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  res.json({ battery: batteryState(rows[0]) });
});

export const createBattery = asyncHandler(async (req, res) => {
  const b = req.body;
  const [r] = await pool.query(
    `INSERT INTO batteries (serial_number, brand, purchase_date, warranty_end, replace_after_months, cost)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [b.serial_number.trim(), b.brand || null, b.purchase_date || null, b.warranty_end || null, num(b.replace_after_months, 36), num(b.cost, 0)]
  );
  res.locals.audit = {
    action: 'CREATE', entity: 'battery', entityId: r.insertId,
    newValues: { serial_number: b.serial_number, brand: b.brand || null, warranty_end: b.warranty_end || null },
  };
  res.status(201).json({ id: r.insertId });
});

export const updateBattery = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body;
  const [rows] = await pool.query('SELECT * FROM batteries WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  const old = rows[0];

  await pool.query(
    `UPDATE batteries
     SET serial_number = ?, brand = ?, purchase_date = ?, warranty_end = ?, replace_after_months = ?, cost = ? WHERE id = ?`,
    [
      b.serial_number.trim(), b.brand || null, b.purchase_date || null, b.warranty_end || null,
      num(b.replace_after_months, Number(old.replace_after_months)), num(b.cost, Number(old.cost)), id,
    ]
  );
  res.locals.audit = {
    action: 'UPDATE', entity: 'battery', entityId: id,
    oldValues: { serial_number: old.serial_number, brand: old.brand, warranty_end: old.warranty_end },
    newValues: { serial_number: b.serial_number, brand: b.brand || null, warranty_end: b.warranty_end || null },
  };
  res.json({ message: 'ok' });
});

export const installBattery = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { vehicle_id } = req.body;
  const installedDate = req.body.installed_date || todayStr();

  await withTransaction(async (conn) => {
    const [[battery]] = await conn.query('SELECT * FROM batteries WHERE id = ? FOR UPDATE', [id]);
    if (!battery) throw httpError(404, 'errors.notFound');
    if (battery.status !== 'in_stock') throw httpError(409, 'errors.invalidState');

    const [[vehicle]] = await conn.query('SELECT id FROM vehicles WHERE id = ? FOR UPDATE', [vehicle_id]);
    if (!vehicle) throw httpError(404, 'errors.notFound');

    const [existing] = await conn.query("SELECT id FROM batteries WHERE vehicle_id = ? AND status = 'installed' LIMIT 1", [vehicle.id]);
    if (existing.length) throw httpError(409, 'errors.batteryExists');

    await conn.query(
      "UPDATE batteries SET vehicle_id = ?, installed_date = ?, status = 'installed' WHERE id = ?",
      [vehicle.id, installedDate, id]
    );
  });

  res.locals.audit = {
    action: 'UPDATE', entity: 'battery', entityId: id,
    oldValues: { status: 'in_stock' }, newValues: { status: 'installed', vehicle_id: Number(vehicle_id), installed_date: installedDate },
  };
  res.json({ message: 'ok' });
});

export const removeBattery = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const status = req.body.status;

  const old = await withTransaction(async (conn) => {
    const [[battery]] = await conn.query('SELECT * FROM batteries WHERE id = ? FOR UPDATE', [id]);
    if (!battery) throw httpError(404, 'errors.notFound');
    if (battery.status !== 'installed') throw httpError(409, 'errors.invalidState');

    await conn.query(
      'UPDATE batteries SET vehicle_id = NULL, status = ?, installed_date = IF(? = \'in_stock\', NULL, installed_date) WHERE id = ?',
      [status, status, id]
    );
    return battery;
  });

  res.locals.audit = {
    action: 'UPDATE', entity: 'battery', entityId: id,
    oldValues: { status: 'installed', vehicle_id: old.vehicle_id }, newValues: { status },
  };
  res.json({ message: 'ok' });
});

export const deleteBattery = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM batteries WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  if (rows[0].status === 'installed') throw httpError(409, 'errors.invalidState');

  await pool.query('DELETE FROM batteries WHERE id = ?', [id]);
  res.locals.audit = {
    action: 'DELETE', entity: 'battery', entityId: id,
    oldValues: { serial_number: rows[0].serial_number, brand: rows[0].brand, status: rows[0].status },
  };
  res.json({ message: 'ok' });
});