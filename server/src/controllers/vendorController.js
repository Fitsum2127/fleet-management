import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { flag } from '../utils/values.js';

const decorate = (v) => ({ ...v, is_active: !!v.is_active });

export const listVendors = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, is_active } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(ve.name LIKE ? OR ve.contact_person LIKE ? OR ve.specialization LIKE ? OR ve.phone LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (is_active !== undefined && is_active !== '') { where.push('ve.is_active = ?'); params.push(flag(is_active)); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM vendors ve ${w}`, params);
  const [rows] = await pool.query(
    `SELECT ve.*,
            (SELECT COUNT(*) FROM work_orders w WHERE w.vendor_id = ve.id) AS job_count,
            (SELECT COALESCE(SUM(w.external_cost), 0) FROM work_orders w WHERE w.vendor_id = ve.id AND w.status = 'completed') AS total_spent
     FROM vendors ve ${w} ORDER BY ve.name LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows.map((r) => ({ ...decorate(r), job_count: Number(r.job_count), total_spent: Number(r.total_spent) })), Number(total), { page, limit }));
});

export const getVendor = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM vendors WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  const [jobs] = await pool.query(
    `SELECT w.id, w.wo_no, w.title, w.status, w.external_cost, w.finance_status, w.opened_at, v.plate_number
     FROM work_orders w JOIN vehicles v ON v.id = w.vehicle_id
     WHERE w.vendor_id = ? ORDER BY w.id DESC LIMIT 20`,
    [id]
  );
  const [quotes] = await pool.query(
    `SELECT q.id, q.work_order_id, q.amount, q.is_approved, q.warranty_start, q.warranty_end, q.created_at, w.wo_no
     FROM vendor_quotes q JOIN work_orders w ON w.id = q.work_order_id
     WHERE q.vendor_id = ? ORDER BY q.id DESC LIMIT 20`,
    [id]
  );
  res.json({ vendor: decorate(rows[0]), jobs, quotes: quotes.map((q) => ({ ...q, is_approved: !!q.is_approved })) });
});

export const listWarranties = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { status } = req.query;
  const where = ['vq.is_approved = 1', 'vq.warranty_end IS NOT NULL'];

  if (status === 'active') where.push('vq.warranty_end >= CURDATE()');
  if (status === 'expiring') where.push('vq.warranty_end BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)');
  if (status === 'expired') where.push('vq.warranty_end < CURDATE()');

  const w = whereClause(where);
  const join = `FROM vendor_quotes vq
    JOIN work_orders w ON w.id = vq.work_order_id
    JOIN vehicles v ON v.id = w.vehicle_id
    JOIN vendors ve ON ve.id = vq.vendor_id`;

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${join} ${w}`);
  const [rows] = await pool.query(
    `SELECT vq.id, vq.work_order_id, vq.amount, vq.warranty_start, vq.warranty_end,
            DATEDIFF(vq.warranty_end, CURDATE()) AS days_left,
            w.wo_no, w.title, v.plate_number, ve.name AS vendor_name
     ${join} ${w} ORDER BY vq.warranty_end ASC LIMIT ? OFFSET ?`,
    [limit, offset]
  );
  res.json(paged(rows, Number(total), { page, limit }));
});

export const createVendor = asyncHandler(async (req, res) => {
  const b = req.body;
  const [r] = await pool.query(
    `INSERT INTO vendors (name, contact_person, phone, email, address, specialization, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [b.name.trim(), b.contact_person || null, b.phone || null, b.email || null, b.address || null, b.specialization || null, flag(b.is_active, 1)]
  );
  res.locals.audit = { action: 'CREATE', entity: 'vendor', entityId: r.insertId, newValues: { name: b.name, phone: b.phone || null } };
  res.status(201).json({ id: r.insertId });
});

export const updateVendor = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body;
  const [rows] = await pool.query('SELECT * FROM vendors WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await pool.query(
    `UPDATE vendors
     SET name = ?, contact_person = ?, phone = ?, email = ?, address = ?, specialization = ?, is_active = ? WHERE id = ?`,
    [b.name.trim(), b.contact_person || null, b.phone || null, b.email || null, b.address || null, b.specialization || null, flag(b.is_active, rows[0].is_active), id]
  );
  res.locals.audit = {
    action: 'UPDATE', entity: 'vendor', entityId: id,
    oldValues: { name: rows[0].name, phone: rows[0].phone, is_active: !!rows[0].is_active },
    newValues: { name: b.name, phone: b.phone || null, is_active: !!flag(b.is_active, rows[0].is_active) },
  };
  res.json({ message: 'ok' });
});

export const deleteVendor = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM vendors WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await pool.query('DELETE FROM vendors WHERE id = ?', [id]);
  res.locals.audit = { action: 'DELETE', entity: 'vendor', entityId: id, oldValues: { name: rows[0].name } };
  res.json({ message: 'ok' });
});