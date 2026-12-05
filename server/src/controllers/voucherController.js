import crypto from 'crypto';
import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { withTransaction } from '../utils/db.js';
import { todayStr } from '../utils/dates.js';
import { driverOf } from '../utils/driverLookup.js';
import { notifyRole, notifyUser } from '../utils/notify.js';
import { round2 } from '../utils/values.js';

const BASE = `
  SELECT fv.*, v.plate_number, v.make, v.model, d.name AS department_name, d.name_am AS department_name_am,
         iu.full_name AS issued_by_name, au.full_name AS approved_by_name
  FROM fuel_vouchers fv
  JOIN vehicles v ON v.id = fv.vehicle_id
  LEFT JOIN departments d ON d.id = fv.department_id
  LEFT JOIN users iu ON iu.id = fv.issued_by
  LEFT JOIN users au ON au.id = fv.approved_by`;

const COUNT = `
  SELECT COUNT(*) AS total
  FROM fuel_vouchers fv
  JOIN vehicles v ON v.id = fv.vehicle_id`;

const plusDays = (n) => {
  const d = new Date(Date.now() + n * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function driverVehicleIds(userId) {
  const driver = await driverOf(userId);
  const [t] = await pool.query(
    "SELECT DISTINCT vehicle_id FROM trips WHERE driver_id = ? AND status IN ('scheduled', 'in_progress')",
    [driver.id]
  );
  const ids = t.map((r) => r.vehicle_id);
  if (driver.assigned_vehicle_id) ids.push(driver.assigned_vehicle_id);
  return ids;
}

async function usedLiters(conn, departmentId, month) {
  const [[row]] = await conn.query(
    `SELECT COALESCE(SUM(liters), 0) AS used FROM fuel_vouchers
     WHERE department_id = ? AND DATE_FORMAT(created_at, '%Y-%m') = ? AND status IN ('issued', 'approved', 'redeemed')`,
    [departmentId, month]
  );
  return Number(row.used);
}

export const listVouchers = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, status, vehicle_id, department_id, from, to } = req.query;
  const where = [];
  const params = [];

  if (req.user.role === 'driver') {
    const ids = await driverVehicleIds(req.user.id);
    if (!ids.length) return res.json(paged([], 0, { page, limit }));
    where.push("fv.vehicle_id IN (?) AND fv.status = 'approved' AND fv.expiry_date >= CURDATE()");
    params.push(ids);
  }
  if (q) {
    where.push('(fv.code LIKE ? OR v.plate_number LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  if (status) { where.push('fv.status = ?'); params.push(status); }
  if (vehicle_id) { where.push('fv.vehicle_id = ?'); params.push(vehicle_id); }
  if (department_id) { where.push('fv.department_id = ?'); params.push(department_id); }
  if (from) { where.push('fv.created_at >= ?'); params.push(`${from} 00:00:00`); }
  if (to) { where.push('fv.created_at <= ?'); params.push(`${to} 23:59:59`); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`${COUNT} ${w}`, params);
  const [rows] = await pool.query(
    `${BASE} ${w} ORDER BY FIELD(fv.status, 'issued', 'approved', 'redeemed', 'expired', 'rejected'), fv.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows, Number(total), { page, limit }));
});

export const voucherStats = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT status, COUNT(*) AS count, COALESCE(SUM(liters), 0) AS liters, COALESCE(SUM(estimated_cost), 0) AS cost FROM fuel_vouchers GROUP BY status'
  );
  const byStatus = {};
  rows.forEach((r) => { byStatus[r.status] = { count: Number(r.count), liters: Number(r.liters), cost: Number(r.cost) }; });
  res.json({ byStatus });
});

export const getVoucher = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query(`${BASE} WHERE fv.id = ?`, [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  if (req.user.role === 'driver') {
    const ids = await driverVehicleIds(req.user.id);
    if (!ids.includes(rows[0].vehicle_id) || rows[0].status !== 'approved') throw httpError(404, 'errors.notFound');
  }
  res.json({ voucher: rows[0] });
});

export const createVoucher = asyncHandler(async (req, res) => {
  const b = req.body;
  const liters = Number(b.liters);
  const expiry = b.expiry_date || plusDays(14);
  if (expiry < todayStr()) throw httpError(400, 'errors.pastDate');

  const created = await withTransaction(async (conn) => {
    const [[vehicle]] = await conn.query('SELECT id, plate_number, tank_capacity, department_id FROM vehicles WHERE id = ?', [b.vehicle_id]);
    if (!vehicle) throw httpError(404, 'errors.notFound');
    if (liters > Number(vehicle.tank_capacity) * 2) throw httpError(400, 'errors.exceedsTank');

    const departmentId = b.department_id ? Number(b.department_id) : vehicle.department_id;
    if (!departmentId) throw httpError(400, 'errors.noDepartment');

    const month = todayStr().slice(0, 7);
    const [[quota]] = await conn.query('SELECT * FROM fuel_quotas WHERE department_id = ? AND month = ? FOR UPDATE', [departmentId, month]);
    if (quota) {
      const used = await usedLiters(conn, departmentId, month);
      if (used + liters > Number(quota.quota_liters)) throw httpError(409, 'errors.quotaExceeded');
    }

    const [[price]] = await conn.query(
      'SELECT AVG(price_per_liter) AS p FROM fuel_logs WHERE fuel_date >= DATE_SUB(NOW(), INTERVAL 90 DAY)'
    );
    const unitPrice = price.p ? Number(price.p) : Number(process.env.FUEL_PRICE) || 85;
    const estimated = round2(liters * unitPrice);
    const code = `FV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    const [ins] = await conn.query(
      `INSERT INTO fuel_vouchers (code, vehicle_id, department_id, liters, estimated_cost, expiry_date, issued_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [code, vehicle.id, departmentId, liters, estimated, expiry, req.user.id]
    );

    await notifyRole('finance', {
      title: 'notif.voucherApprovalNeeded', message: 'notif.voucherApprovalNeededMsg', type: 'info', link: '/vouchers',
      params: { code, plate: vehicle.plate_number, liters },
    }, conn);
    return { id: ins.insertId, code, estimated_cost: estimated };
  });

  res.locals.audit = {
    action: 'CREATE', entity: 'fuel_voucher', entityId: created.id,
    newValues: { code: created.code, vehicle_id: Number(b.vehicle_id), liters, expiry_date: expiry },
  };
  res.status(201).json(created);
});

export const decideVoucher = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { decision } = req.body;

  await withTransaction(async (conn) => {
    const [[fv]] = await conn.query('SELECT * FROM fuel_vouchers WHERE id = ? FOR UPDATE', [id]);
    if (!fv) throw httpError(404, 'errors.notFound');
    if (fv.status !== 'issued') throw httpError(409, 'errors.invalidState');
    if (decision === 'approve' && fv.expiry_date < todayStr()) throw httpError(400, 'errors.voucherExpired');

    await conn.query('UPDATE fuel_vouchers SET status = ?, approved_by = ? WHERE id = ?', [
      decision === 'approve' ? 'approved' : 'rejected', req.user.id, id,
    ]);
    if (fv.issued_by) {
      await notifyUser(fv.issued_by, {
        title: decision === 'approve' ? 'notif.voucherApproved' : 'notif.voucherRejected',
        message: 'notif.voucherDecisionMsg',
        type: decision === 'approve' ? 'success' : 'danger',
        link: '/vouchers',
        params: { code: fv.code },
      }, conn);
    }
  });

  res.locals.audit = {
    action: decision === 'approve' ? 'APPROVE' : 'REJECT', entity: 'fuel_voucher', entityId: id,
    oldValues: { status: 'issued' }, newValues: { status: decision === 'approve' ? 'approved' : 'rejected' },
  };
  res.json({ message: 'ok' });
});

export const deleteVoucher = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM fuel_vouchers WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  if (!['issued', 'rejected', 'expired'].includes(rows[0].status)) throw httpError(409, 'errors.invalidState');

  await pool.query('DELETE FROM fuel_vouchers WHERE id = ?', [id]);
  res.locals.audit = {
    action: 'DELETE', entity: 'fuel_voucher', entityId: id,
    oldValues: { code: rows[0].code, liters: rows[0].liters, status: rows[0].status },
  };
  res.json({ message: 'ok' });
});

export const listQuotas = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req, { defaultLimit: 12 });
  const { month, department_id } = req.query;
  const where = [];
  const params = [];

  if (req.user.role === 'department_head') {
    if (!req.user.department_id) return res.json(paged([], 0, { page, limit }));
    where.push('q.department_id = ?');
    params.push(req.user.department_id);
  } else if (department_id) {
    where.push('q.department_id = ?');
    params.push(department_id);
  }
  if (month) { where.push('q.month = ?'); params.push(month); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM fuel_quotas q ${w}`, params);
  const [rows] = await pool.query(
    `SELECT q.*, d.name AS department_name, d.name_am AS department_name_am,
            COALESCE((SELECT SUM(fv.liters) FROM fuel_vouchers fv
                      WHERE fv.department_id = q.department_id AND DATE_FORMAT(fv.created_at, '%Y-%m') = q.month
                        AND fv.status IN ('issued', 'approved', 'redeemed')), 0) AS used_liters
     FROM fuel_quotas q JOIN departments d ON d.id = q.department_id
     ${w} ORDER BY q.month DESC, d.name LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(
    paged(
      rows.map((r) => ({
        ...r,
        quota_liters: Number(r.quota_liters),
        used_liters: Number(r.used_liters),
        remaining_liters: Number(r.quota_liters) - Number(r.used_liters),
      })),
      Number(total),
      { page, limit }
    )
  );
});

export const saveQuota = asyncHandler(async (req, res) => {
  const { department_id, month, quota_liters } = req.body;

  await pool.query(
    `INSERT INTO fuel_quotas (department_id, month, quota_liters) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE quota_liters = VALUES(quota_liters)`,
    [department_id, month, quota_liters]
  );
  const [[row]] = await pool.query('SELECT id FROM fuel_quotas WHERE department_id = ? AND month = ?', [department_id, month]);

  res.locals.audit = {
    action: 'UPDATE', entity: 'fuel_quota', entityId: row.id,
    newValues: { department_id: Number(department_id), month, quota_liters: Number(quota_liters) },
  };
  res.status(201).json({ id: row.id });
});

export const deleteQuota = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM fuel_quotas WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await pool.query('DELETE FROM fuel_quotas WHERE id = ?', [id]);
  res.locals.audit = {
    action: 'DELETE', entity: 'fuel_quota', entityId: id,
    oldValues: { department_id: rows[0].department_id, month: rows[0].month, quota_liters: rows[0].quota_liters },
  };
  res.json({ message: 'ok' });
});