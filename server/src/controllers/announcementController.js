import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { flag } from '../utils/values.js';
import { notifyRole } from '../utils/notify.js';

const ALL_ROLES = ['system_admin', 'fleet_manager', 'department_head', 'driver', 'mechanic', 'gatekeeper', 'finance', 'storekeeper'];
const AUDIENCE_ROLES = { all: ALL_ROLES, staff: ['department_head'], drivers: ['driver'] };
const VISIBLE_AUDIENCES = { department_head: ['all', 'staff'], driver: ['all', 'drivers'] };

const BASE = `
  SELECT a.*, u.full_name AS author_name
  FROM announcements a LEFT JOIN users u ON u.id = a.created_by`;

const decorate = (a) => ({ ...a, is_published: !!a.is_published });

async function notifyAudience(announcement) {
  for (const role of AUDIENCE_ROLES[announcement.audience] || []) {
    await notifyRole(role, {
      title: 'notif.announcement', message: 'notif.announcementMsg', type: 'info', link: '/announcements',
      params: { title: announcement.title },
    });
  }
}

export const publicList = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req, { defaultLimit: 10, maxLimit: 50 });
  const where = ['a.is_published = 1', "a.audience = 'all'"];
  const params = [];
  if (req.query.q) {
    where.push('(a.title LIKE ? OR a.body LIKE ?)');
    params.push(`%${req.query.q}%`, `%${req.query.q}%`);
  }
  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM announcements a ${w}`, params);
  const [rows] = await pool.query(
    `SELECT a.id, a.title, a.body, a.created_at FROM announcements a ${w} ORDER BY a.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows, Number(total), { page, limit }));
});

export const listAnnouncements = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, audience, is_published } = req.query;
  const where = [];
  const params = [];

  const manager = ['system_admin', 'fleet_manager'].includes(req.user.role);
  if (!manager) {
    where.push('a.is_published = 1');
    where.push('a.audience IN (?)');
    params.push(VISIBLE_AUDIENCES[req.user.role] || ['all']);
  } else {
    if (audience) { where.push('a.audience = ?'); params.push(audience); }
    if (is_published !== undefined && is_published !== '') { where.push('a.is_published = ?'); params.push(flag(is_published)); }
  }
  if (q) { where.push('(a.title LIKE ? OR a.body LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM announcements a ${w}`, params);
  const [rows] = await pool.query(`${BASE} ${w} ORDER BY a.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  res.json(paged(rows.map(decorate), Number(total), { page, limit }));
});

export const createAnnouncement = asyncHandler(async (req, res) => {
  const b = req.body;
  const published = flag(b.is_published, 1);
  const [r] = await pool.query(
    'INSERT INTO announcements (title, body, audience, is_published, created_by) VALUES (?, ?, ?, ?, ?)',
    [b.title.trim(), b.body.trim(), b.audience || 'all', published, req.user.id]
  );
  if (published) await notifyAudience({ title: b.title.trim(), audience: b.audience || 'all' });

  res.locals.audit = {
    action: 'CREATE', entity: 'announcement', entityId: r.insertId,
    newValues: { title: b.title, audience: b.audience || 'all', is_published: !!published },
  };
  res.status(201).json({ id: r.insertId });
});

export const updateAnnouncement = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM announcements WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  const b = req.body;
  const published = flag(b.is_published, rows[0].is_published);
  await pool.query('UPDATE announcements SET title = ?, body = ?, audience = ?, is_published = ? WHERE id = ?', [
    b.title.trim(), b.body.trim(), b.audience || rows[0].audience, published, id,
  ]);
  if (published && !rows[0].is_published) await notifyAudience({ title: b.title.trim(), audience: b.audience || rows[0].audience });

  res.locals.audit = {
    action: 'UPDATE', entity: 'announcement', entityId: id,
    oldValues: { title: rows[0].title, audience: rows[0].audience, is_published: !!rows[0].is_published },
    newValues: { title: b.title, audience: b.audience || rows[0].audience, is_published: !!published },
  };
  res.json({ message: 'ok' });
});

export const deleteAnnouncement = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT title FROM announcements WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await pool.query('DELETE FROM announcements WHERE id = ?', [id]);
  res.locals.audit = { action: 'DELETE', entity: 'announcement', entityId: id, oldValues: { title: rows[0].title } };
  res.json({ message: 'ok' });
});