import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { driverOf } from '../utils/driverLookup.js';
import { round2 } from '../utils/values.js';

const STANDARD_HOURS = 8;
const overtimeRate = () => Number(process.env.OVERTIME_RATE) || 60;

const pad = (n) => String(n).padStart(2, '0');
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toMinutes = (t) => {
  const [h, m] = String(t).split(':').map(Number);
  return h * 60 + (m || 0);
};

function hoursOf(start, end) {
  let mins = toMinutes(end) - toMinutes(start);
  if (mins <= 0) mins += 24 * 60;
  const hours = round2(mins / 60);
  return { hours, overtime: round2(Math.max(hours - STANDARD_HOURS, 0)) };
}

function weekRange(dateStr) {
  const base = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date();
  const offset = (base.getDay() + 6) % 7;
  const start = new Date(base.getFullYear(), base.getMonth(), base.getDate() - offset);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  return { start: fmt(start), end: fmt(end) };
}

const BASE = `
  SELECT s.*, u.full_name AS driver_name, d.employee_id
  FROM driver_shifts s
  JOIN drivers d ON d.id = s.driver_id
  JOIN users u ON u.id = d.user_id`;

export const listShifts = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, driver_id, from, to } = req.query;
  const where = [];
  const params = [];

  if (req.user.role === 'driver') {
    const driver = await driverOf(req.user.id);
    where.push('s.driver_id = ?');
    params.push(driver.id);
  } else if (driver_id) {
    where.push('s.driver_id = ?');
    params.push(driver_id);
  }
  if (q) { where.push('u.full_name LIKE ?'); params.push(`%${q}%`); }
  if (from) { where.push('s.shift_date >= ?'); params.push(from); }
  if (to) { where.push('s.shift_date <= ?'); params.push(to); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM driver_shifts s JOIN drivers d ON d.id = s.driver_id JOIN users u ON u.id = d.user_id ${w}`,
    params
  );
  const [rows] = await pool.query(`${BASE} ${w} ORDER BY s.shift_date DESC, s.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  res.json(paged(rows, Number(total), { page, limit }));
});

export const weeklySummary = asyncHandler(async (req, res) => {
  const { start, end } = weekRange(req.query.week_start);
  const params = [start, end];
  let scope = '';

  if (req.user.role === 'driver') {
    const driver = await driverOf(req.user.id);
    scope = 'AND d.id = ?';
    params.push(driver.id);
  }

  const [rows] = await pool.query(
    `SELECT d.id AS driver_id, u.full_name AS driver_name, d.employee_id,
            COUNT(s.id) AS shifts, COALESCE(SUM(s.hours_worked), 0) AS total_hours, COALESCE(SUM(s.overtime_hours), 0) AS overtime_hours
     FROM drivers d
     JOIN users u ON u.id = d.user_id
     LEFT JOIN driver_shifts s ON s.driver_id = d.id AND s.shift_date BETWEEN ? AND ?
     WHERE d.status <> 'inactive' ${scope}
     GROUP BY d.id, u.full_name, d.employee_id ORDER BY u.full_name`,
    params
  );
  const rate = overtimeRate();
  res.json({
    week_start: start,
    week_end: end,
    overtime_rate: rate,
    data: rows.map((r) => ({
      driver_id: r.driver_id,
      driver_name: r.driver_name,
      employee_id: r.employee_id,
      shifts: Number(r.shifts),
      total_hours: Number(r.total_hours),
      overtime_hours: Number(r.overtime_hours),
      overtime_pay: round2(Number(r.overtime_hours) * rate),
    })),
  });
});

export const createShift = asyncHandler(async (req, res) => {
  const b = req.body;
  const { hours, overtime } = hoursOf(b.start_time, b.end_time);

  const [r] = await pool.query(
    `INSERT INTO driver_shifts (driver_id, shift_date, start_time, end_time, hours_worked, overtime_hours, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [b.driver_id, b.shift_date, b.start_time, b.end_time, hours, overtime, b.notes || null]
  );
  res.locals.audit = {
    action: 'CREATE', entity: 'driver_shift', entityId: r.insertId,
    newValues: { driver_id: Number(b.driver_id), shift_date: b.shift_date, hours_worked: hours, overtime_hours: overtime },
  };
  res.status(201).json({ id: r.insertId, hours_worked: hours, overtime_hours: overtime });
});

export const updateShift = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body;
  const [rows] = await pool.query('SELECT * FROM driver_shifts WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  const { hours, overtime } = hoursOf(b.start_time, b.end_time);

  await pool.query(
    `UPDATE driver_shifts
     SET driver_id = ?, shift_date = ?, start_time = ?, end_time = ?, hours_worked = ?, overtime_hours = ?, notes = ? WHERE id = ?`,
    [b.driver_id, b.shift_date, b.start_time, b.end_time, hours, overtime, b.notes || null, id]
  );
  res.locals.audit = {
    action: 'UPDATE', entity: 'driver_shift', entityId: id,
    oldValues: { shift_date: rows[0].shift_date, hours_worked: rows[0].hours_worked, overtime_hours: rows[0].overtime_hours },
    newValues: { shift_date: b.shift_date, hours_worked: hours, overtime_hours: overtime },
  };
  res.json({ message: 'ok' });
});

export const deleteShift = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM driver_shifts WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await pool.query('DELETE FROM driver_shifts WHERE id = ?', [id]);
  res.locals.audit = {
    action: 'DELETE', entity: 'driver_shift', entityId: id,
    oldValues: { driver_id: rows[0].driver_id, shift_date: rows[0].shift_date, hours_worked: rows[0].hours_worked },
  };
  res.json({ message: 'ok' });
});