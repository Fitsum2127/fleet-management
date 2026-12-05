import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { withTransaction } from '../utils/db.js';
import { todayStr } from '../utils/dates.js';
import { driverOf } from '../utils/driverLookup.js';
import { startTrip, completeTrip } from '../services/tripService.js';

const BASE = `
  SELECT t.*, tr.request_no, tr.origin, tr.destination, tr.purpose, tr.trip_date, tr.return_date,
         tr.departure_time, tr.return_time, tr.passenger_count, tr.passenger_names, tr.trip_type,
         tr.priority, tr.requester_id, tr.department_id, tr.status AS request_status,
         ru.full_name AS requester_name, ru.phone AS requester_phone,
         v.plate_number, v.make, v.model, v.current_odometer,
         du.full_name AS driver_name,
         gp.id AS gate_pass_id, gp.code AS gate_pass_code, gp.status AS gate_pass_status,
         (SELECT COUNT(*) FROM inspections i WHERE i.trip_id = t.id AND i.inspection_type = 'pre_trip') AS pre_trip_done,
         (SELECT COUNT(*) FROM inspections i WHERE i.trip_id = t.id AND i.inspection_type = 'post_trip') AS post_trip_done
  FROM trips t
  JOIN trip_requests tr ON tr.id = t.request_id
  JOIN users ru ON ru.id = tr.requester_id
  JOIN vehicles v ON v.id = t.vehicle_id
  JOIN drivers d ON d.id = t.driver_id
  JOIN users du ON du.id = d.user_id
  LEFT JOIN gate_passes gp ON gp.trip_id = t.id`;

const COUNT = `
  SELECT COUNT(*) AS total
  FROM trips t
  JOIN trip_requests tr ON tr.id = t.request_id
  JOIN vehicles v ON v.id = t.vehicle_id
  JOIN drivers d ON d.id = t.driver_id
  JOIN users du ON du.id = d.user_id`;

const decorate = (t) => ({ ...t, pre_trip_done: Number(t.pre_trip_done) > 0, post_trip_done: Number(t.post_trip_done) > 0 });

async function listFor(req, res, forcedDriverId = null) {
  const { page, limit, offset } = getPaging(req);
  const { q, status, vehicle_id, driver_id, from, to } = req.query;
  const where = [];
  const params = [];

  if (forcedDriverId) {
    where.push('t.driver_id = ?');
    params.push(forcedDriverId);
  } else if (driver_id) {
    where.push('t.driver_id = ?');
    params.push(driver_id);
  }
  if (q) {
    where.push('(tr.request_no LIKE ? OR tr.destination LIKE ? OR v.plate_number LIKE ? OR du.full_name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (status) { where.push('t.status = ?'); params.push(status); }
  if (vehicle_id) { where.push('t.vehicle_id = ?'); params.push(vehicle_id); }
  if (from) { where.push('tr.trip_date >= ?'); params.push(from); }
  if (to) { where.push('tr.trip_date <= ?'); params.push(to); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`${COUNT} ${w}`, params);
  const [rows] = await pool.query(
    `${BASE} ${w} ORDER BY FIELD(t.status, 'in_progress', 'scheduled', 'completed', 'cancelled'), tr.trip_date DESC, t.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows.map(decorate), Number(total), { page, limit }));
}

export const listTrips = asyncHandler(async (req, res) => listFor(req, res));

export const myTrips = asyncHandler(async (req, res) => {
  const driver = await driverOf(req.user.id);
  return listFor(req, res, driver.id);
});

export const getTrip = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const params = [id];
  let extra = '';
  if (req.user.role === 'driver') {
    const driver = await driverOf(req.user.id);
    extra = ' AND t.driver_id = ?';
    params.push(driver.id);
  }
  const [rows] = await pool.query(`${BASE} WHERE t.id = ?${extra}`, params);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  const [inspections] = await pool.query(
    `SELECT i.id, i.inspection_type, i.has_critical_failure, i.odometer, i.created_at,
            (SELECT COUNT(*) FROM inspection_items ii WHERE ii.inspection_id = i.id AND ii.result = 'problem') AS problem_count
     FROM inspections i WHERE i.trip_id = ? ORDER BY i.id`,
    [id]
  );
  const [passes] = await pool.query(
    `SELECT id, code, token, status, valid_from, expires_at, exit_time, entry_time, exit_odometer, entry_odometer
     FROM gate_passes WHERE trip_id = ?`,
    [id]
  );
  const [perDiems] = await pool.query('SELECT * FROM per_diems WHERE trip_id = ?', [id]);

  res.json({ trip: decorate(rows[0]), inspections, gate_pass: passes[0] || null, per_diem: perDiems[0] || null });
});

export const startMyTrip = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const driver = await driverOf(req.user.id);
  const odometer = req.body.odometer === undefined || req.body.odometer === '' ? null : Number(req.body.odometer);

  await withTransaction(async (conn) => {
    const [[row]] = await conn.query(
      'SELECT t.id, t.driver_id, t.status, tr.trip_date FROM trips t JOIN trip_requests tr ON tr.id = t.request_id WHERE t.id = ?',
      [id]
    );
    if (!row) throw httpError(404, 'errors.notFound');
    if (row.driver_id !== driver.id) throw httpError(403, 'errors.forbidden');
    if (row.status !== 'scheduled') throw httpError(409, 'errors.invalidState');
    if (row.trip_date > todayStr()) throw httpError(400, 'errors.tripNotToday');

    const [pre] = await conn.query("SELECT id FROM inspections WHERE trip_id = ? AND inspection_type = 'pre_trip' LIMIT 1", [id]);
    if (!pre.length) throw httpError(400, 'errors.preTripRequired');

    await startTrip(conn, id, odometer);
  });

  res.locals.audit = { action: 'UPDATE', entity: 'trip', entityId: id, oldValues: { status: 'scheduled' }, newValues: { status: 'in_progress', odometer } };
  res.json({ message: 'ok' });
});

export const completeMyTrip = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const driver = await driverOf(req.user.id);
  const { end_odometer, passengers, notes } = req.body;

  const result = await withTransaction(async (conn) => {
    const [[row]] = await conn.query('SELECT driver_id FROM trips WHERE id = ?', [id]);
    if (!row) throw httpError(404, 'errors.notFound');
    if (row.driver_id !== driver.id) throw httpError(403, 'errors.forbidden');

    const r = await completeTrip(conn, id, {
      endOdometer: end_odometer,
      passengers: passengers === undefined || passengers === '' ? null : Number(passengers),
      notes: notes || null,
    });
    if (!r.completed) throw httpError(409, 'errors.invalidState');
    return r;
  });

  res.locals.audit = {
    action: 'UPDATE', entity: 'trip', entityId: id,
    oldValues: { status: 'in_progress' }, newValues: { status: 'completed', end_odometer: Number(end_odometer), distance: result.distance },
  };
  res.json({ distance: result.distance });
});