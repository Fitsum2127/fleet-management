import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { withTransaction } from '../utils/db.js';
import { tempNumber, formatNumber } from '../utils/numbering.js';
import { notifyRole, notifyUser } from '../utils/notify.js';
import { num } from '../utils/values.js';

const NEXT = {
  submitted: ['under_review', 'rejected'],
  under_review: ['approved', 'rejected'],
  approved: ['settled'],
};

const BASE = `
  SELECT c.*, i.incident_date, i.location, i.severity, i.vehicle_id, v.plate_number,
         u.full_name AS driver_name, cu.full_name AS created_by_name
  FROM insurance_claims c
  JOIN incidents i ON i.id = c.incident_id
  JOIN vehicles v ON v.id = i.vehicle_id
  LEFT JOIN drivers d ON d.id = i.driver_id
  LEFT JOIN users u ON u.id = d.user_id
  LEFT JOIN users cu ON cu.id = c.created_by`;

const COUNT = `
  SELECT COUNT(*) AS total
  FROM insurance_claims c
  JOIN incidents i ON i.id = c.incident_id
  JOIN vehicles v ON v.id = i.vehicle_id`;

const addHistory = (conn, claimId, status, note, userId) =>
  conn.query('INSERT INTO claim_history (claim_id, status, note, changed_by) VALUES (?, ?, ?, ?)', [claimId, status, note || null, userId]);

export const listClaims = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, status, from, to } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(c.claim_no LIKE ? OR v.plate_number LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  if (status) { where.push('c.status = ?'); params.push(status); }
  if (from) { where.push('c.created_at >= ?'); params.push(`${from} 00:00:00`); }
  if (to) { where.push('c.created_at <= ?'); params.push(`${to} 23:59:59`); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`${COUNT} ${w}`, params);
  const [rows] = await pool.query(
    `${BASE} ${w} ORDER BY FIELD(c.status, 'submitted', 'under_review', 'approved', 'settled', 'rejected'), c.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows, Number(total), { page, limit }));
});

export const claimStats = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT status, COUNT(*) AS count, COALESCE(SUM(claim_amount), 0) AS claimed, COALESCE(SUM(settled_amount), 0) AS settled FROM insurance_claims GROUP BY status'
  );
  const byStatus = {};
  rows.forEach((r) => { byStatus[r.status] = { count: Number(r.count), claimed: Number(r.claimed), settled: Number(r.settled) }; });
  res.json({ byStatus });
});

export const getClaim = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query(`${BASE} WHERE c.id = ?`, [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  const [history] = await pool.query(
    `SELECT h.*, u.full_name AS user_name FROM claim_history h LEFT JOIN users u ON u.id = h.changed_by
     WHERE h.claim_id = ? ORDER BY h.id`,
    [id]
  );
  res.json({ claim: rows[0], history, next_statuses: NEXT[rows[0].status] || [] });
});

export const createClaim = asyncHandler(async (req, res) => {
  const b = req.body;

  const created = await withTransaction(async (conn) => {
    const [[incident]] = await conn.query(
      'SELECT i.id, v.plate_number FROM incidents i JOIN vehicles v ON v.id = i.vehicle_id WHERE i.id = ? FOR UPDATE',
      [b.incident_id]
    );
    if (!incident) throw httpError(404, 'errors.notFound');

    const [active] = await conn.query("SELECT id FROM insurance_claims WHERE incident_id = ? AND status <> 'rejected' LIMIT 1", [incident.id]);
    if (active.length) throw httpError(409, 'errors.claimExists');

    const [ins] = await conn.query(
      'INSERT INTO insurance_claims (incident_id, claim_no, claim_amount, notes, created_by) VALUES (?, ?, ?, ?, ?)',
      [incident.id, tempNumber(), b.claim_amount, b.notes || null, req.user.id]
    );
    const claimNo = formatNumber('CLM', ins.insertId);
    await conn.query('UPDATE insurance_claims SET claim_no = ? WHERE id = ?', [claimNo, ins.insertId]);
    await addHistory(conn, ins.insertId, 'submitted', b.notes, req.user.id);

    await notifyRole('finance', {
      title: 'notif.claimSubmitted', message: 'notif.claimSubmittedMsg', type: 'info', link: `/claims/${ins.insertId}`,
      params: { claim_no: claimNo, plate: incident.plate_number, amount: Number(b.claim_amount) },
    }, conn);
    return { id: ins.insertId, claim_no: claimNo };
  });

  res.locals.audit = {
    action: 'CREATE', entity: 'insurance_claim', entityId: created.id,
    newValues: { claim_no: created.claim_no, incident_id: Number(b.incident_id), claim_amount: Number(b.claim_amount) },
  };
  res.status(201).json(created);
});

export const updateClaim = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM insurance_claims WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  const old = rows[0];
  if (!['submitted', 'under_review'].includes(old.status)) throw httpError(409, 'errors.invalidState');

  await pool.query('UPDATE insurance_claims SET claim_amount = ?, notes = ? WHERE id = ?', [
    num(req.body.claim_amount, Number(old.claim_amount)), req.body.notes ?? old.notes, id,
  ]);
  res.locals.audit = {
    action: 'UPDATE', entity: 'insurance_claim', entityId: id,
    oldValues: { claim_amount: old.claim_amount, notes: old.notes },
    newValues: { claim_amount: num(req.body.claim_amount, Number(old.claim_amount)), notes: req.body.notes ?? old.notes },
  };
  res.json({ message: 'ok' });
});

export const changeStatus = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { status, note } = req.body;
  const settled = num(req.body.settled_amount, 0);

  const old = await withTransaction(async (conn) => {
    const [[claim]] = await conn.query('SELECT * FROM insurance_claims WHERE id = ? FOR UPDATE', [id]);
    if (!claim) throw httpError(404, 'errors.notFound');
    if (!(NEXT[claim.status] || []).includes(status)) throw httpError(409, 'errors.invalidState');
    if (status === 'rejected' && !note) throw httpError(400, 'errors.reasonRequired');
    if (status === 'settled' && settled <= 0) throw httpError(400, 'errors.settledRequired');

    await conn.query('UPDATE insurance_claims SET status = ?, settled_amount = ?, notes = COALESCE(?, notes) WHERE id = ?', [
      status, status === 'settled' ? settled : claim.settled_amount, note || null, id,
    ]);
    await addHistory(conn, id, status, note, req.user.id);

    if (claim.created_by && claim.created_by !== req.user.id) {
      await notifyUser(claim.created_by, {
        title: 'notif.claimStatus', message: 'notif.claimStatusMsg', type: status === 'rejected' ? 'danger' : 'info',
        link: `/claims/${id}`, params: { claim_no: claim.claim_no, status },
      }, conn);
    }
    return claim;
  });

  res.locals.audit = {
    action: status === 'rejected' ? 'REJECT' : status === 'approved' ? 'APPROVE' : 'UPDATE',
    entity: 'insurance_claim', entityId: id,
    oldValues: { status: old.status, settled_amount: old.settled_amount },
    newValues: { status, settled_amount: status === 'settled' ? settled : old.settled_amount, note: note || null },
  };
  res.json({ message: 'ok' });
});

export const deleteClaim = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM insurance_claims WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  if (!['submitted', 'rejected'].includes(rows[0].status)) throw httpError(409, 'errors.invalidState');

  await pool.query('DELETE FROM insurance_claims WHERE id = ?', [id]);
  res.locals.audit = {
    action: 'DELETE', entity: 'insurance_claim', entityId: id,
    oldValues: { claim_no: rows[0].claim_no, claim_amount: rows[0].claim_amount, status: rows[0].status },
  };
  res.json({ message: 'ok' });
});