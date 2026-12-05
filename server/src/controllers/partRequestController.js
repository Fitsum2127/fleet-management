import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { withTransaction } from '../utils/db.js';
import { notifyRole, notifyUser } from '../utils/notify.js';
import { isOpen } from '../services/maintenanceService.js';
import { adjustStock, consumePartForWorkOrder } from '../services/stockService.js';

const BASE = `
  SELECT pr.*, p.part_no, p.name AS part_name, p.unit, p.quantity AS stock_quantity,
         u.full_name AS requested_by_name, rv.full_name AS reviewed_by_name, w.wo_no
  FROM parts_requests pr
  JOIN spare_parts p ON p.id = pr.part_id
  LEFT JOIN users u ON u.id = pr.requested_by
  LEFT JOIN users rv ON rv.id = pr.reviewed_by
  LEFT JOIN work_orders w ON w.id = pr.work_order_id`;

const COUNT = `
  SELECT COUNT(*) AS total
  FROM parts_requests pr
  JOIN spare_parts p ON p.id = pr.part_id
  LEFT JOIN users u ON u.id = pr.requested_by`;

export const listRequests = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, status, part_id } = req.query;
  const where = [];
  const params = [];

  if (req.user.role === 'mechanic') {
    where.push('pr.requested_by = ?');
    params.push(req.user.id);
  }
  if (q) {
    where.push('(p.part_no LIKE ? OR p.name LIKE ? OR u.full_name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (status) { where.push('pr.status = ?'); params.push(status); }
  if (part_id) { where.push('pr.part_id = ?'); params.push(part_id); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`${COUNT} ${w}`, params);
  const [rows] = await pool.query(
    `${BASE} ${w} ORDER BY FIELD(pr.status, 'pending', 'approved', 'issued', 'rejected'), pr.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows, Number(total), { page, limit }));
});

export const createRequest = asyncHandler(async (req, res) => {
  const b = req.body;
  const [parts] = await pool.query('SELECT id, name FROM spare_parts WHERE id = ?', [b.part_id]);
  if (!parts.length) throw httpError(404, 'errors.notFound');

  if (b.work_order_id) {
    const [wo] = await pool.query('SELECT status FROM work_orders WHERE id = ?', [b.work_order_id]);
    if (!wo.length) throw httpError(404, 'errors.notFound');
    if (!isOpen(wo[0].status)) throw httpError(409, 'errors.invalidState');
  }

  const [r] = await pool.query(
    'INSERT INTO parts_requests (work_order_id, part_id, quantity, requested_by, note) VALUES (?, ?, ?, ?, ?)',
    [b.work_order_id || null, b.part_id, b.quantity, req.user.id, b.note || null]
  );

  await notifyRole('storekeeper', {
    title: 'notif.partRequested', message: 'notif.partRequestedMsg', type: 'info', link: '/part-requests',
    params: { part: parts[0].name, quantity: Number(b.quantity), mechanic: req.user.full_name },
  });

  res.locals.audit = {
    action: 'CREATE', entity: 'parts_request', entityId: r.insertId,
    newValues: { part_id: Number(b.part_id), quantity: Number(b.quantity), work_order_id: b.work_order_id || null },
  };
  res.status(201).json({ id: r.insertId });
});

export const decideRequest = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { decision, note } = req.body;
  if (decision === 'reject' && !note) throw httpError(400, 'errors.reasonRequired');

  await withTransaction(async (conn) => {
    const [[pr]] = await conn.query(
      `SELECT pr.*, p.name AS part_name FROM parts_requests pr JOIN spare_parts p ON p.id = pr.part_id WHERE pr.id = ? FOR UPDATE`,
      [id]
    );
    if (!pr) throw httpError(404, 'errors.notFound');
    if (pr.status !== 'pending') throw httpError(409, 'errors.invalidState');

    const status = decision === 'approve' ? 'approved' : 'rejected';
    await conn.query(
      'UPDATE parts_requests SET status = ?, reviewed_by = ?, note = COALESCE(?, note) WHERE id = ?',
      [status, req.user.id, note || null, id]
    );
    if (pr.requested_by) {
      await notifyUser(pr.requested_by, {
        title: decision === 'approve' ? 'notif.partApproved' : 'notif.partRejected',
        message: 'notif.partDecisionMsg',
        type: decision === 'approve' ? 'success' : 'danger',
        link: '/part-requests',
        params: { part: pr.part_name, quantity: pr.quantity },
      }, conn);
    }
  });

  res.locals.audit = {
    action: decision === 'approve' ? 'APPROVE' : 'REJECT', entity: 'parts_request', entityId: id,
    oldValues: { status: 'pending' }, newValues: { status: decision === 'approve' ? 'approved' : 'rejected', note: note || null },
  };
  res.json({ message: 'ok' });
});

export const issueRequest = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);

  await withTransaction(async (conn) => {
    const [[pr]] = await conn.query(
      `SELECT pr.*, p.name AS part_name FROM parts_requests pr JOIN spare_parts p ON p.id = pr.part_id WHERE pr.id = ? FOR UPDATE`,
      [id]
    );
    if (!pr) throw httpError(404, 'errors.notFound');
    if (pr.status !== 'approved') throw httpError(409, 'errors.invalidState');

    if (pr.work_order_id) {
      await consumePartForWorkOrder(conn, {
        workOrderId: pr.work_order_id, partId: pr.part_id, quantity: pr.quantity, userId: req.user.id, note: `Request #${pr.id}`,
      });
    } else {
      await adjustStock(conn, {
        partId: pr.part_id, delta: -pr.quantity, refType: 'parts_request', refId: pr.id, note: `Request #${pr.id}`, userId: req.user.id,
      });
    }
    await conn.query("UPDATE parts_requests SET status = 'issued' WHERE id = ?", [id]);

    if (pr.requested_by) {
      await notifyUser(pr.requested_by, {
        title: 'notif.partIssued', message: 'notif.partIssuedMsg', type: 'success', link: '/part-requests',
        params: { part: pr.part_name, quantity: pr.quantity },
      }, conn);
    }
  });

  res.locals.audit = { action: 'UPDATE', entity: 'parts_request', entityId: id, oldValues: { status: 'approved' }, newValues: { status: 'issued' } };
  res.json({ message: 'ok' });
});

export const deleteRequest = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM parts_requests WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  const isOwner = rows[0].requested_by === req.user.id;
  if (!isOwner && !['system_admin', 'storekeeper'].includes(req.user.role)) throw httpError(403, 'errors.forbidden');
  if (rows[0].status !== 'pending') throw httpError(409, 'errors.invalidState');

  await pool.query('DELETE FROM parts_requests WHERE id = ?', [id]);
  res.locals.audit = {
    action: 'DELETE', entity: 'parts_request', entityId: id,
    oldValues: { part_id: rows[0].part_id, quantity: rows[0].quantity, status: rows[0].status },
  };
  res.json({ message: 'ok' });
});