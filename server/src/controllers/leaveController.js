import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { todayStr } from '../utils/dates.js';
import { driverOf } from '../utils/driverLookup.js';
import { notifyRole, notifyUser } from '../utils/notify.js';

const BASE = `
  SELECT l.*, u.full_name AS driver_name, d.employee_id, rv.full_name AS reviewer_name
  FROM driver_leaves l
  JOIN drivers d ON d.id = l.driver_id
  JOIN users u ON u.id = d.user_id
  LEFT JOIN users rv ON rv.id = l.reviewed_by`;

export const listLeaves = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, status, driver_id, leave_type, from, to } = req.query;
  const where = [];
  const params = [];

  if (req.user.role === 'driver') {
    const driver = await driverOf(req.user.id);
    where.push('l.driver_id = ?');
    params.push(driver.id);
  } else if (driver_id) {
    where.push('l.driver_id = ?');
    params.push(driver_id);
  }
  if (q) { where.push('u.full_name LIKE ?'); params.push(`%${q}%`); }
  if (status) { where.push('l.status = ?'); params.push(status); }
  if (leave_type) { where.push('l.leave_type = ?'); params.push(leave_type); }
  if (from) { where.push('l.end_date >= ?'); params.push(from); }
  if (to) { where.push('l.start_date <= ?'); params.push(to); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM driver_leaves l JOIN drivers d ON d.id = l.driver_id JOIN users u ON u.id = d.user_id ${w}`,
    params
  );
  const [rows] = await pool.query(`${BASE} ${w} ORDER BY l.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  res.json(paged(rows, Number(total), { page, limit }));
});

export const createLeave = asyncHandler(async (req, res) => {
  const driver = await driverOf(req.user.id);
  const { leave_type, start_date, end_date, reason } = req.body;

  if (start_date < todayStr()) throw httpError(400, 'errors.pastDate');
  if (end_date < start_date) throw httpError(400, 'errors.returnBeforeDeparture');

  const [overlap] = await pool.query(
    `SELECT id FROM driver_leaves
     WHERE driver_id = ? AND status IN ('pending', 'approved') AND start_date <= ? AND end_date >= ? LIMIT 1`,
    [driver.id, end_date, start_date]
  );
  if (overlap.length) throw httpError(409, 'errors.leaveOverlap');

  const [r] = await pool.query(
    'INSERT INTO driver_leaves (driver_id, leave_type, start_date, end_date, reason) VALUES (?, ?, ?, ?, ?)',
    [driver.id, leave_type, start_date, end_date, reason || null]
  );

  await notifyRole('fleet_manager', {
    title: 'notif.leaveRequested',
    message: 'notif.leaveRequestedMsg',
    link: '/leaves',
    params: { driver: req.user.full_name, from: start_date, to: end_date },
  });

  res.locals.audit = {
    action: 'CREATE', entity: 'driver_leave', entityId: r.insertId,
    newValues: { leave_type, start_date, end_date, reason },
  };
  res.status(201).json({ id: r.insertId });
});

export const decideLeave = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { decision, note } = req.body;

  const [rows] = await pool.query(
    'SELECT l.*, d.user_id AS driver_user_id FROM driver_leaves l JOIN drivers d ON d.id = l.driver_id WHERE l.id = ?',
    [id]
  );
  if (!rows.length) throw httpError(404, 'errors.notFound');
  const leave = rows[0];
  if (leave.status !== 'pending') throw httpError(409, 'errors.invalidState');

  if (decision === 'rejected' && !note) throw httpError(400, 'errors.reasonRequired');
  if (decision === 'approved') {
    const [conflict] = await pool.query(
      `SELECT request_no FROM trip_requests
       WHERE driver_id = ? AND status IN ('assigned', 'in_progress') AND trip_date <= ? AND return_date >= ? LIMIT 1`,
      [leave.driver_id, leave.end_date, leave.start_date]
    );
    if (conflict.length) throw httpError(409, 'errors.driverHasTrips');
  }

  await pool.query(
    'UPDATE driver_leaves SET status = ?, reviewed_by = ?, review_note = ? WHERE id = ?',
    [decision, req.user.id, note || null, id]
  );
  await notifyUser(leave.driver_user_id, {
    title: decision === 'approved' ? 'notif.leaveApproved' : 'notif.leaveRejected',
    message: 'notif.leaveDecidedMsg',
    type: decision === 'approved' ? 'success' : 'danger',
    link: '/leaves',
    params: { from: leave.start_date, to: leave.end_date },
  });

  res.locals.audit = {
    action: decision === 'approved' ? 'APPROVE' : 'REJECT', entity: 'driver_leave', entityId: id,
    oldValues: { status: 'pending' }, newValues: { status: decision, note: note || null },
  };
  res.json({ message: 'ok' });
});

export const deleteLeave = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM driver_leaves WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  if (req.user.role === 'driver') {
    const driver = await driverOf(req.user.id);
    if (rows[0].driver_id !== driver.id) throw httpError(403, 'errors.forbidden');
    if (rows[0].status !== 'pending') throw httpError(409, 'errors.invalidState');
  }

  await pool.query('DELETE FROM driver_leaves WHERE id = ?', [id]);
  res.locals.audit = {
    action: 'DELETE', entity: 'driver_leave', entityId: id,
    oldValues: { driver_id: rows[0].driver_id, start_date: rows[0].start_date, end_date: rows[0].end_date, status: rows[0].status },
  };
  res.json({ message: 'ok' });
});