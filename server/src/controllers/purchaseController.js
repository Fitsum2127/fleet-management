import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { withTransaction } from '../utils/db.js';
import { todayStr } from '../utils/dates.js';
import { notifyRole, notifyUser } from '../utils/notify.js';
import { num, round2 } from '../utils/values.js';
import { adjustStock } from '../services/stockService.js';

const BASE = `
  SELECT pu.*, p.part_no, p.unit, u.full_name AS requested_by_name, rv.full_name AS reviewed_by_name
  FROM purchase_requests pu
  LEFT JOIN spare_parts p ON p.id = pu.part_id
  LEFT JOIN users u ON u.id = pu.requested_by
  LEFT JOIN users rv ON rv.id = pu.reviewed_by`;

const COUNT = `
  SELECT COUNT(*) AS total
  FROM purchase_requests pu
  LEFT JOIN spare_parts p ON p.id = pu.part_id
  LEFT JOIN users u ON u.id = pu.requested_by`;

export const listPurchases = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, status, from, to } = req.query;
  const where = [];
  const params = [];

  if (req.user.role === 'mechanic') {
    where.push('pu.requested_by = ?');
    params.push(req.user.id);
  }
  if (q) {
    where.push('(pu.item_name LIKE ? OR p.part_no LIKE ? OR u.full_name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (status) { where.push('pu.status = ?'); params.push(status); }
  if (from) { where.push('pu.created_at >= ?'); params.push(`${from} 00:00:00`); }
  if (to) { where.push('pu.created_at <= ?'); params.push(`${to} 23:59:59`); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`${COUNT} ${w}`, params);
  const [rows] = await pool.query(
    `${BASE} ${w} ORDER BY FIELD(pu.status, 'pending', 'approved', 'purchased', 'rejected'), pu.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows, Number(total), { page, limit }));
});

export const purchaseStats = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT status, COUNT(*) AS count, COALESCE(SUM(estimated_cost), 0) AS amount FROM purchase_requests GROUP BY status'
  );
  const byStatus = {};
  rows.forEach((r) => { byStatus[r.status] = { count: Number(r.count), amount: Number(r.amount) }; });
  res.json({ byStatus });
});

export const createPurchase = asyncHandler(async (req, res) => {
  const b = req.body;
  let itemName = b.item_name ? b.item_name.trim() : '';
  let partId = b.part_id ? Number(b.part_id) : null;

  if (partId) {
    const [p] = await pool.query('SELECT name FROM spare_parts WHERE id = ?', [partId]);
    if (!p.length) throw httpError(404, 'errors.notFound');
    itemName = itemName || p[0].name;
  }
  if (!itemName) throw httpError(422, 'errors.validation');

  const [r] = await pool.query(
    `INSERT INTO purchase_requests (part_id, item_name, quantity, estimated_cost, requested_by, note)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [partId, itemName, b.quantity, num(b.estimated_cost, 0), req.user.id, b.note || null]
  );

  await notifyRole('finance', {
    title: 'notif.purchaseRequested', message: 'notif.purchaseRequestedMsg', type: 'info', link: '/purchase-requests',
    params: { item: itemName, quantity: Number(b.quantity), amount: num(b.estimated_cost, 0) },
  });

  res.locals.audit = {
    action: 'CREATE', entity: 'purchase_request', entityId: r.insertId,
    newValues: { item_name: itemName, part_id: partId, quantity: Number(b.quantity), estimated_cost: num(b.estimated_cost, 0) },
  };
  res.status(201).json({ id: r.insertId });
});

export const decidePurchase = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { decision, note } = req.body;
  if (decision === 'reject' && !note) throw httpError(400, 'errors.reasonRequired');

  await withTransaction(async (conn) => {
    const [[pu]] = await conn.query('SELECT * FROM purchase_requests WHERE id = ? FOR UPDATE', [id]);
    if (!pu) throw httpError(404, 'errors.notFound');
    if (pu.status !== 'pending') throw httpError(409, 'errors.invalidState');

    await conn.query(
      'UPDATE purchase_requests SET status = ?, reviewed_by = ?, note = COALESCE(?, note) WHERE id = ?',
      [decision === 'approve' ? 'approved' : 'rejected', req.user.id, note || null, id]
    );
    if (pu.requested_by) {
      await notifyUser(pu.requested_by, {
        title: decision === 'approve' ? 'notif.purchaseApproved' : 'notif.purchaseRejected',
        message: 'notif.purchaseDecisionMsg',
        type: decision === 'approve' ? 'success' : 'danger',
        link: '/purchase-requests',
        params: { item: pu.item_name },
      }, conn);
    }
  });

  res.locals.audit = {
    action: decision === 'approve' ? 'APPROVE' : 'REJECT', entity: 'purchase_request', entityId: id,
    oldValues: { status: 'pending' }, newValues: { status: decision === 'approve' ? 'approved' : 'rejected', note: note || null },
  };
  res.json({ message: 'ok' });
});

export const receivePurchase = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);

  const result = await withTransaction(async (conn) => {
    const [[pu]] = await conn.query('SELECT * FROM purchase_requests WHERE id = ? FOR UPDATE', [id]);
    if (!pu) throw httpError(404, 'errors.notFound');
    if (pu.status !== 'approved') throw httpError(409, 'errors.invalidState');

    const actual = num(req.body.actual_cost, Number(pu.estimated_cost));
    if (pu.part_id) {
      await adjustStock(conn, {
        partId: pu.part_id, delta: Number(pu.quantity), unitCost: round2(actual / Number(pu.quantity)),
        refType: 'purchase_request', refId: id, note: `Purchase #${id}`, userId: req.user.id,
      });
    }
    await conn.query("UPDATE purchase_requests SET status = 'purchased', estimated_cost = ? WHERE id = ?", [actual, id]);
    if (actual > 0) {
      await conn.query(
        `INSERT INTO expenses (category, amount, reference_type, reference_id, description, expense_date, created_by)
         VALUES ('parts', ?, 'purchase_request', ?, ?, ?, ?)`,
        [actual, id, `Purchase: ${pu.item_name} x${pu.quantity}`, todayStr(), req.user.id]
      );
    }
    await notifyRole('finance', {
      title: 'notif.purchaseReceived', message: 'notif.purchaseReceivedMsg', type: 'success', link: '/purchase-requests',
      params: { item: pu.item_name, amount: actual },
    }, conn);
    return { pu, actual };
  });

  res.locals.audit = {
    action: 'UPDATE', entity: 'purchase_request', entityId: id,
    oldValues: { status: 'approved', estimated_cost: result.pu.estimated_cost },
    newValues: { status: 'purchased', actual_cost: result.actual },
  };
  res.json({ message: 'ok' });
});

export const deletePurchase = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM purchase_requests WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  const isOwner = rows[0].requested_by === req.user.id;
  if (!isOwner && req.user.role !== 'system_admin') throw httpError(403, 'errors.forbidden');
  if (rows[0].status !== 'pending') throw httpError(409, 'errors.invalidState');

  await pool.query('DELETE FROM purchase_requests WHERE id = ?', [id]);
  res.locals.audit = {
    action: 'DELETE', entity: 'purchase_request', entityId: id,
    oldValues: { item_name: rows[0].item_name, quantity: rows[0].quantity, status: rows[0].status },
  };
  res.json({ message: 'ok' });
});