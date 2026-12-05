import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { notifyRole } from '../utils/notify.js';

export const submitMessage = asyncHandler(async (req, res) => {
  const b = req.body;
  const [r] = await pool.query(
    'INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)',
    [b.name.trim(), b.email.trim().toLowerCase(), b.subject.trim(), b.message.trim()]
  );
  const payload = {
    title: 'notif.contactMessage', message: 'notif.contactMessageMsg', type: 'info', link: '/contact-messages',
    params: { name: b.name.trim(), subject: b.subject.trim() },
  };
  await notifyRole('system_admin', payload);
  await notifyRole('fleet_manager', payload);

  res.locals.audit = {
    action: 'CREATE', entity: 'contact_message', entityId: r.insertId, userName: 'Public',
    newValues: { name: b.name, email: b.email, subject: b.subject },
  };
  res.status(201).json({ id: r.insertId });
});

export const listMessages = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, status } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(name LIKE ? OR email LIKE ? OR subject LIKE ? OR message LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (status) { where.push('status = ?'); params.push(status); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM contact_messages ${w}`, params);
  const [[{ unread }]] = await pool.query("SELECT COUNT(*) AS unread FROM contact_messages WHERE status = 'new'");
  const [rows] = await pool.query(
    `SELECT * FROM contact_messages ${w} ORDER BY status = 'new' DESC, id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json({ ...paged(rows, Number(total), { page, limit }), unread: Number(unread) });
});

export const setStatus = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [r] = await pool.query('UPDATE contact_messages SET status = ? WHERE id = ?', [req.body.status, id]);
  if (!r.affectedRows) throw httpError(404, 'errors.notFound');
  res.json({ message: 'ok' });
});

export const deleteMessage = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT subject, email FROM contact_messages WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await pool.query('DELETE FROM contact_messages WHERE id = ?', [id]);
  res.locals.audit = { action: 'DELETE', entity: 'contact_message', entityId: id, oldValues: rows[0] };
  res.json({ message: 'ok' });
});