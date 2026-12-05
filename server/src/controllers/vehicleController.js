import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { computeDepreciation } from '../utils/depreciation.js';
import { publicPath, removeFile } from '../middleware/upload.js';

const BASE = `
  SELECT v.*, d.name AS department_name, d.name_am AS department_name_am,
    (SELECT COALESCE(SUM(w.total_cost), 0) FROM work_orders w
      WHERE w.vehicle_id = v.id AND w.status = 'completed') AS maintenance_cost
  FROM vehicles v
  LEFT JOIN departments d ON d.id = v.department_id`;

const FIELDS = [
  'plate_number', 'make', 'model', 'chassis_number', 'engine_number', 'year', 'seats',
  'vehicle_type', 'fuel_type', 'tank_capacity', 'purchase_date', 'purchase_price',
  'salvage_value', 'useful_life_years', 'current_odometer', 'department_id', 'notes',
];
const NULLABLE = new Set(['chassis_number', 'engine_number', 'year', 'purchase_date', 'department_id', 'notes']);

function clean(body) {
  const out = {};
  for (const key of FIELDS) {
    let value = body[key];
    if (value === undefined) continue;
    if (value === '' || value === 'null') {
      if (!NULLABLE.has(key)) continue;
      value = null;
    }
    out[key] = typeof value === 'string' ? value.trim() : value;
  }
  return out;
}

const decorate = (v) => ({ ...v, ...computeDepreciation(v, Number(v.maintenance_cost)) });

export const listVehicles = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, status, fuel_type, department_id, vehicle_type } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(v.plate_number LIKE ? OR v.make LIKE ? OR v.model LIKE ? OR v.chassis_number LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (status) { where.push('v.status = ?'); params.push(status); }
  if (fuel_type) { where.push('v.fuel_type = ?'); params.push(fuel_type); }
  if (vehicle_type) { where.push('v.vehicle_type = ?'); params.push(vehicle_type); }
  if (department_id) { where.push('v.department_id = ?'); params.push(department_id); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM vehicles v ${w}`, params);
  const [rows] = await pool.query(`${BASE} ${w} ORDER BY v.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);

  res.json(paged(rows.map(decorate), Number(total), { page, limit }));
});

export const getVehicle = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query(`${BASE} WHERE v.id = ?`, [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  const [documents] = await pool.query(
    `SELECT vd.*, DATEDIFF(vd.expiry_date, CURDATE()) AS days_left
     FROM vehicle_documents vd WHERE vd.vehicle_id = ? ORDER BY vd.expiry_date IS NULL, vd.expiry_date`,
    [id]
  );
  const [[trips]] = await pool.query(
    `SELECT COUNT(*) AS trips, COALESCE(SUM(distance), 0) AS km
     FROM trips WHERE vehicle_id = ? AND status = 'completed'`,
    [id]
  );
  const [[fuel]] = await pool.query(
    `SELECT COALESCE(SUM(liters), 0) AS liters, COALESCE(SUM(total_cost), 0) AS cost
     FROM fuel_logs WHERE vehicle_id = ?`,
    [id]
  );

  const vehicle = decorate(rows[0]);
  res.json({
    vehicle,
    documents,
    stats: {
      trips: Number(trips.trips),
      km: Number(trips.km),
      fuel_liters: Number(fuel.liters),
      fuel_cost: Number(fuel.cost),
      maintenance_cost: Number(vehicle.maintenance_cost),
    },
  });
});

export const vehicleStats = asyncHandler(async (req, res) => {
  const [rows] = await pool.query('SELECT status, COUNT(*) AS count FROM vehicles GROUP BY status');
  const byStatus = { available: 0, in_use: 0, under_maintenance: 0, out_of_service: 0 };
  rows.forEach((r) => { byStatus[r.status] = Number(r.count); });
  const total = Object.values(byStatus).reduce((a, b) => a + b, 0);

  const [[docs]] = await pool.query(
    `SELECT COUNT(*) AS expiring FROM vehicle_documents
     WHERE expiry_date IS NOT NULL AND expiry_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)`
  );
  res.json({ total, byStatus, expiringDocuments: Number(docs.expiring) });
});

export const createVehicle = asyncHandler(async (req, res) => {
  const data = clean(req.body);
  if (req.file) data.photo = publicPath('vehicles', req.file);
  const cols = Object.keys(data);

  try {
    const [result] = await pool.query(
      `INSERT INTO vehicles (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
      cols.map((c) => data[c])
    );
    res.locals.audit = { action: 'CREATE', entity: 'vehicle', entityId: result.insertId, newValues: data };
    res.status(201).json({ id: result.insertId });
  } catch (err) {
    if (req.file) removeFile(data.photo);
    throw err;
  }
});

export const updateVehicle = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM vehicles WHERE id = ?', [id]);
  if (!rows.length) {
    if (req.file) removeFile(publicPath('vehicles', req.file));
    throw httpError(404, 'errors.notFound');
  }
  const old = rows[0];

  const data = clean(req.body);
  if (req.file) data.photo = publicPath('vehicles', req.file);
  const cols = Object.keys(data);

  if (cols.length) {
    try {
      await pool.query(
        `UPDATE vehicles SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
        [...cols.map((c) => data[c]), id]
      );
    } catch (err) {
      if (req.file) removeFile(data.photo);
      throw err;
    }
    if (req.file) removeFile(old.photo);
  }

  const oldValues = {};
  cols.forEach((c) => { oldValues[c] = old[c]; });
  res.locals.audit = { action: 'UPDATE', entity: 'vehicle', entityId: id, oldValues, newValues: data };
  res.json({ message: 'ok' });
});

export const setVehicleStatus = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT status FROM vehicles WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  if (rows[0].status === 'in_use') throw httpError(400, 'errors.vehicleInUse');

  await pool.query('UPDATE vehicles SET status = ? WHERE id = ?', [req.body.status, id]);
  res.locals.audit = {
    action: 'UPDATE', entity: 'vehicle', entityId: id,
    oldValues: { status: rows[0].status }, newValues: { status: req.body.status },
  };
  res.json({ message: 'ok' });
});

export const deleteVehicle = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM vehicles WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  const [docs] = await pool.query('SELECT file_path FROM vehicle_documents WHERE vehicle_id = ?', [id]);

  await pool.query('DELETE FROM vehicles WHERE id = ?', [id]);

  removeFile(rows[0].photo);
  docs.forEach((d) => removeFile(d.file_path));
  res.locals.audit = {
    action: 'DELETE', entity: 'vehicle', entityId: id,
    oldValues: { plate_number: rows[0].plate_number, make: rows[0].make, model: rows[0].model },
  };
  res.json({ message: 'ok' });
});