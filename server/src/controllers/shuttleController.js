import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';

const flag = (v, fallback = 1) => {
  if (v === undefined || v === null || v === '') return fallback;
  return v === true || v === 'true' || v === 1 || v === '1' ? 1 : 0;
};

const normDays = (v) => (Array.isArray(v) ? v : String(v).split(',')).map((d) => d.trim()).filter(Boolean).join(',');

const normStops = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const list = Array.isArray(v) ? v : String(v).split(',');
  const clean = list.map((s) => String(s).trim()).filter(Boolean);
  return clean.length ? JSON.stringify(clean) : null;
};

export const publicTimetable = asyncHandler(async (req, res) => {
  const [routes] = await pool.query(
    'SELECT id, name, origin, destination, stops FROM shuttle_routes WHERE is_active = 1 ORDER BY name'
  );
  const [schedules] = await pool.query(
    `SELECT s.id, s.route_id, s.departure_time, s.days_of_week, v.plate_number
     FROM shuttle_schedules s LEFT JOIN vehicles v ON v.id = s.vehicle_id
     WHERE s.is_active = 1 ORDER BY s.departure_time`
  );
  res.json({
    data: routes.map((r) => ({
      ...r,
      schedules: schedules
        .filter((s) => s.route_id === r.id)
        .map((s) => ({ ...s, departure_time: String(s.departure_time).slice(0, 5) })),
    })),
  });
});

export const listRoutes = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req, { defaultLimit: 10 });
  const { q, is_active } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(r.name LIKE ? OR r.origin LIKE ? OR r.destination LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (is_active !== undefined && is_active !== '') { where.push('r.is_active = ?'); params.push(flag(is_active)); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM shuttle_routes r ${w}`, params);
  const [rows] = await pool.query(
    `SELECT r.*, (SELECT COUNT(*) FROM shuttle_schedules s WHERE s.route_id = r.id) AS schedule_count
     FROM shuttle_routes r ${w} ORDER BY r.name LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows, Number(total), { page, limit }));
});

export const createRoute = asyncHandler(async (req, res) => {
  const b = req.body;
  const [r] = await pool.query(
    'INSERT INTO shuttle_routes (name, origin, destination, stops, is_active) VALUES (?, ?, ?, ?, ?)',
    [b.name.trim(), b.origin.trim(), b.destination.trim(), normStops(b.stops), flag(b.is_active)]
  );
  res.locals.audit = { action: 'CREATE', entity: 'shuttle_route', entityId: r.insertId, newValues: { name: b.name, origin: b.origin, destination: b.destination } };
  res.status(201).json({ id: r.insertId });
});

export const updateRoute = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM shuttle_routes WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  const b = req.body;

  await pool.query(
    'UPDATE shuttle_routes SET name = ?, origin = ?, destination = ?, stops = ?, is_active = ? WHERE id = ?',
    [b.name.trim(), b.origin.trim(), b.destination.trim(), normStops(b.stops), flag(b.is_active, rows[0].is_active), id]
  );
  res.locals.audit = {
    action: 'UPDATE', entity: 'shuttle_route', entityId: id,
    oldValues: { name: rows[0].name, origin: rows[0].origin, destination: rows[0].destination },
    newValues: { name: b.name, origin: b.origin, destination: b.destination },
  };
  res.json({ message: 'ok' });
});

export const deleteRoute = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT name FROM shuttle_routes WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await pool.query('DELETE FROM shuttle_routes WHERE id = ?', [id]);
  res.locals.audit = { action: 'DELETE', entity: 'shuttle_route', entityId: id, oldValues: { name: rows[0].name } };
  res.json({ message: 'ok' });
});

export const listSchedules = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, route_id, is_active, day } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(r.name LIKE ? OR v.plate_number LIKE ? OR u.full_name LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (route_id) { where.push('s.route_id = ?'); params.push(route_id); }
  if (is_active !== undefined && is_active !== '') { where.push('s.is_active = ?'); params.push(flag(is_active)); }
  if (day) { where.push('FIND_IN_SET(?, s.days_of_week) > 0'); params.push(day); }

  const w = whereClause(where);
  const join = `FROM shuttle_schedules s
    JOIN shuttle_routes r ON r.id = s.route_id
    LEFT JOIN vehicles v ON v.id = s.vehicle_id
    LEFT JOIN drivers d ON d.id = s.driver_id
    LEFT JOIN users u ON u.id = d.user_id`;

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${join} ${w}`, params);
  const [rows] = await pool.query(
    `SELECT s.*, r.name AS route_name, r.origin, r.destination, v.plate_number, u.full_name AS driver_name
     ${join} ${w} ORDER BY r.name, s.departure_time LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows, Number(total), { page, limit }));
});

export const createSchedule = asyncHandler(async (req, res) => {
  const b = req.body;
  const [r] = await pool.query(
    `INSERT INTO shuttle_schedules (route_id, departure_time, days_of_week, vehicle_id, driver_id, is_active)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [b.route_id, b.departure_time, normDays(b.days_of_week), b.vehicle_id || null, b.driver_id || null, flag(b.is_active)]
  );
  res.locals.audit = {
    action: 'CREATE', entity: 'shuttle_schedule', entityId: r.insertId,
    newValues: { route_id: b.route_id, departure_time: b.departure_time, days_of_week: normDays(b.days_of_week) },
  };
  res.status(201).json({ id: r.insertId });
});

export const updateSchedule = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM shuttle_schedules WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  const b = req.body;

  await pool.query(
    `UPDATE shuttle_schedules
     SET route_id = ?, departure_time = ?, days_of_week = ?, vehicle_id = ?, driver_id = ?, is_active = ? WHERE id = ?`,
    [b.route_id, b.departure_time, normDays(b.days_of_week), b.vehicle_id || null, b.driver_id || null, flag(b.is_active, rows[0].is_active), id]
  );
  res.locals.audit = {
    action: 'UPDATE', entity: 'shuttle_schedule', entityId: id,
    oldValues: { departure_time: rows[0].departure_time, days_of_week: rows[0].days_of_week },
    newValues: { departure_time: b.departure_time, days_of_week: normDays(b.days_of_week) },
  };
  res.json({ message: 'ok' });
});

export const deleteSchedule = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT route_id, departure_time FROM shuttle_schedules WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await pool.query('DELETE FROM shuttle_schedules WHERE id = ?', [id]);
  res.locals.audit = { action: 'DELETE', entity: 'shuttle_schedule', entityId: id, oldValues: rows[0] };
  res.json({ message: 'ok' });
});