import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { withTransaction } from '../utils/db.js';
import { todayStr } from '../utils/dates.js';
import { driverOf } from '../utils/driverLookup.js';
import { notifyUser } from '../utils/notify.js';
import { num, round2 } from '../utils/values.js';
import { checkBudget } from '../services/budgetService.js';

const BASE = `
  SELECT pd.*, u.full_name AS driver_name, d.employee_id, au.full_name AS approved_by_name, tr.request_no
  FROM per_diems pd
  JOIN drivers d ON d.id = pd.driver_id
  JOIN users u ON u.id = d.user_id
  LEFT JOIN users au ON au.id = pd.approved_by
  LEFT JOIN trips t ON t.id = pd.trip_id
  LEFT JOIN trip_requests tr ON tr.id = t.request_id`;

const COUNT = `
  SELECT COUNT(*) AS total
  FROM per_diems pd
  JOIN drivers d ON d.id = pd.driver_id
  JOIN users u ON u.id = d.user_id`;

async function rateFor(destination) {
  if (destination) {
    const [[row]] = await pool.query('SELECT rate FROM per_diem_rates WHERE destination = ?', [destination.trim()]);
    if (row) return Number(row.rate);
  }
  return Number(process.env.PER_DIEM_RATE) || 600;
}

export const listPerDiems = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, status, driver_id, from, to } = req.query;
  const where = [];
  const params = [];

  if (req.user.role === 'driver') {
    const driver = await driverOf(req.user.id);
    where.push('pd.driver_id = ?');
    params.push(driver.id);
  } else if (driver_id) {
    where.push('pd.driver_id = ?');
    params.push(driver_id);
  }
  if (q) { where.push('(u.full_name LIKE ? OR pd.destination LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
  if (status) { where.push('pd.status = ?'); params.push(status); }
  if (from) { where.push('pd.created_at >= ?'); params.push(`${from} 00:00:00`); }
  if (to) { where.push('pd.created_at <= ?'); params.push(`${to} 23:59:59`); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`${COUNT} ${w}`, params);
  const [rows] = await pool.query(
    `${BASE} ${w} ORDER BY FIELD(pd.status, 'pending', 'approved', 'paid', 'rejected'), pd.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows, Number(total), { page, limit }));
});

export const perDiemStats = asyncHandler(async (req, res) => {
  const [rows] = await pool.query('SELECT status, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS amount FROM per_diems GROUP BY status');
  const byStatus = {};
  rows.forEach((r) => { byStatus[r.status] = { count: Number(r.count), amount: Number(r.amount) }; });
  res.json({ byStatus });
});

export const createPerDiem = asyncHandler(async (req, res) => {
  const b = req.body;
  const days = Number(b.days);
  const rate = b.rate ? Number(b.rate) : await rateFor(b.destination);

  if (b.trip_id) {
    const [dup] = await pool.query('SELECT id FROM per_diems WHERE trip_id = ? LIMIT 1', [b.trip_id]);
    if (dup.length) throw httpError(409, 'errors.duplicate');
  }

  const [r] = await pool.query(
    'INSERT INTO per_diems (driver_id, trip_id, destination, days, rate, amount, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [b.driver_id, b.trip_id || null, b.destination || null, days, rate, round2(days * rate), b.note || null]
  );
  res.locals.audit = {
    action: 'CREATE', entity: 'per_diem', entityId: r.insertId,
    newValues: { driver_id: Number(b.driver_id), destination: b.destination || null, days, rate, amount: round2(days * rate) },
  };
  res.status(201).json({ id: r.insertId, amount: round2(days * rate) });
});

export const updatePerDiem = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body;
  const [rows] = await pool.query('SELECT * FROM per_diems WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  const old = rows[0];
  if (old.status !== 'pending') throw httpError(409, 'errors.invalidState');

  const days = num(b.days, Number(old.days));
  const rate = b.rate ? Number(b.rate) : await rateFor(b.destination ?? old.destination);
  await pool.query('UPDATE per_diems SET destination = ?, days = ?, rate = ?, amount = ?, note = ? WHERE id = ?', [
    b.destination ?? old.destination, days, rate, round2(days * rate), b.note ?? old.note, id,
  ]);
  res.locals.audit = {
    action: 'UPDATE', entity: 'per_diem', entityId: id,
    oldValues: { days: old.days, rate: old.rate, amount: old.amount },
    newValues: { days, rate, amount: round2(days * rate) },
  };
  res.json({ message: 'ok' });
});

export const decidePerDiem = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { decision, note } = req.body;
  if (decision === 'reject' && !note) throw httpError(400, 'errors.reasonRequired');

  await withTransaction(async (conn) => {
    const [[pd]] = await conn.query('SELECT * FROM per_diems WHERE id = ? FOR UPDATE', [id]);
    if (!pd) throw httpError(404, 'errors.notFound');
    if (pd.status !== 'pending') throw httpError(409, 'errors.invalidState');

    const [[drv]] = await conn.query('SELECT d.user_id, u.department_id FROM drivers d JOIN users u ON u.id = d.user_id WHERE d.id = ?', [pd.driver_id]);
    const status = decision === 'approve' ? 'approved' : 'rejected';
    await conn.query('UPDATE per_diems SET status = ?, approved_by = ?, note = COALESCE(?, note) WHERE id = ?', [status, req.user.id, note || null, id]);

    if (decision === 'approve') {
      let departmentId = drv.department_id;
      let vehicleId = null;
      if (pd.trip_id) {
        const [[tr]] = await conn.query(
          'SELECT tr.department_id, t.vehicle_id FROM trips t JOIN trip_requests tr ON tr.id = t.request_id WHERE t.id = ?',
          [pd.trip_id]
        );
        if (tr) {
          departmentId = tr.department_id || departmentId;
          vehicleId = tr.vehicle_id;
        }
      }
      await conn.query(
        `INSERT INTO expenses (department_id, vehicle_id, category, amount, reference_type, reference_id, description, expense_date, created_by)
         VALUES (?, ?, 'per_diem', ?, 'per_diem', ?, ?, ?, ?)`,
        [departmentId, vehicleId, pd.amount, id, `Per diem: ${pd.destination || ''}`, todayStr(), req.user.id]
      );
      await checkBudget(conn, departmentId);
    }

    await notifyUser(drv.user_id, {
      title: decision === 'approve' ? 'notif.perDiemApproved' : 'notif.perDiemRejected',
      message: 'notif.perDiemDecisionMsg',
      type: decision === 'approve' ? 'success' : 'danger',
      link: '/per-diem',
      params: { amount: Number(pd.amount), destination: pd.destination || '' },
    }, conn);
  });

  res.locals.audit = {
    action: decision === 'approve' ? 'APPROVE' : 'REJECT', entity: 'per_diem', entityId: id,
    oldValues: { status: 'pending' }, newValues: { status: decision === 'approve' ? 'approved' : 'rejected', note: note || null },
  };
  res.json({ message: 'ok' });
});

export const payPerDiem = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [r] = await pool.query("UPDATE per_diems SET status = 'paid' WHERE id = ? AND status = 'approved'", [id]);
  if (!r.affectedRows) throw httpError(409, 'errors.invalidState');

  res.locals.audit = { action: 'UPDATE', entity: 'per_diem', entityId: id, oldValues: { status: 'approved' }, newValues: { status: 'paid' } };
  res.json({ message: 'ok' });
});

export const deletePerDiem = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM per_diems WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  if (!['pending', 'rejected'].includes(rows[0].status)) throw httpError(409, 'errors.invalidState');

  await pool.query('DELETE FROM per_diems WHERE id = ?', [id]);
  res.locals.audit = {
    action: 'DELETE', entity: 'per_diem', entityId: id,
    oldValues: { driver_id: rows[0].driver_id, amount: rows[0].amount, status: rows[0].status },
  };
  res.json({ message: 'ok' });
});

export const listRates = asyncHandler(async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM per_diem_rates ORDER BY destination');
  res.json({ data: rows.map((r) => ({ ...r, rate: Number(r.rate) })), default_rate: Number(process.env.PER_DIEM_RATE) || 600 });
});

export const saveRate = asyncHandler(async (req, res) => {
  const { destination, rate } = req.body;
  await pool.query(
    'INSERT INTO per_diem_rates (destination, rate) VALUES (?, ?) ON DUPLICATE KEY UPDATE rate = VALUES(rate)',
    [destination.trim(), rate]
  );
  const [[row]] = await pool.query('SELECT id FROM per_diem_rates WHERE destination = ?', [destination.trim()]);
  res.locals.audit = { action: 'UPDATE', entity: 'per_diem_rate', entityId: row.id, newValues: { destination: destination.trim(), rate: Number(rate) } };
  res.status(201).json({ id: row.id });
});

export const deleteRate = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM per_diem_rates WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await pool.query('DELETE FROM per_diem_rates WHERE id = ?', [id]);
  res.locals.audit = { action: 'DELETE', entity: 'per_diem_rate', entityId: id, oldValues: { destination: rows[0].destination, rate: rows[0].rate } };
  res.json({ message: 'ok' });
});