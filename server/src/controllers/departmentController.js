import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';

async function checkHead(headId) {
  if (!headId) return null;
  const [rows] = await pool.query(
    `SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id
     WHERE u.id = ? AND r.code = 'department_head' AND u.is_active = 1`,
    [headId]
  );
  if (!rows.length) throw httpError(400, 'errors.invalidHead');
  return Number(headId);
}

export const listDepartments = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req, { defaultLimit: 20 });
  const { q } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(d.name LIKE ? OR d.name_am LIKE ? OR d.code LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM departments d ${w}`, params);
  const [rows] = await pool.query(
    `SELECT d.*, h.full_name AS head_name,
            (SELECT COUNT(*) FROM users u WHERE u.department_id = d.id) AS user_count,
            (SELECT COUNT(*) FROM vehicles v WHERE v.department_id = d.id) AS vehicle_count
     FROM departments d LEFT JOIN users h ON h.id = d.head_user_id
     ${w} ORDER BY d.name LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows.map((r) => ({ ...r, user_count: Number(r.user_count), vehicle_count: Number(r.vehicle_count) })), Number(total), { page, limit }));
});

export const headCandidates = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT u.id, u.full_name, u.email FROM users u JOIN roles r ON r.id = u.role_id
     WHERE r.code = 'department_head' AND u.is_active = 1 ORDER BY u.full_name`
  );
  res.json({ data: rows });
});

export const createDepartment = asyncHandler(async (req, res) => {
  const b = req.body;
  const head = await checkHead(b.head_user_id);
  const [r] = await pool.query(
    'INSERT INTO departments (code, name, name_am, head_user_id) VALUES (?, ?, ?, ?)',
    [b.code.trim().toUpperCase(), b.name.trim(), b.name_am || null, head]
  );
  res.locals.audit = {
    action: 'CREATE', entity: 'department', entityId: r.insertId,
    newValues: { code: b.code.trim().toUpperCase(), name: b.name, head_user_id: head },
  };
  res.status(201).json({ id: r.insertId });
});

export const updateDepartment = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM departments WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  const b = req.body;
  const head = await checkHead(b.head_user_id);
  await pool.query('UPDATE departments SET code = ?, name = ?, name_am = ?, head_user_id = ? WHERE id = ?', [
    b.code.trim().toUpperCase(), b.name.trim(), b.name_am || null, head, id,
  ]);
  res.locals.audit = {
    action: 'UPDATE', entity: 'department', entityId: id,
    oldValues: { code: rows[0].code, name: rows[0].name, head_user_id: rows[0].head_user_id },
    newValues: { code: b.code.trim().toUpperCase(), name: b.name, head_user_id: head },
  };
  res.json({ message: 'ok' });
});

export const deleteDepartment = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM departments WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  const [[used]] = await pool.query(
    `SELECT (SELECT COUNT(*) FROM users WHERE department_id = ?) AS users,
            (SELECT COUNT(*) FROM vehicles WHERE department_id = ?) AS vehicles,
            (SELECT COUNT(*) FROM trip_requests WHERE department_id = ?) AS requests`,
    [id, id, id]
  );
  if (Number(used.users) + Number(used.vehicles) + Number(used.requests) > 0) throw httpError(409, 'errors.inUse');

  await pool.query('DELETE FROM departments WHERE id = ?', [id]);
  res.locals.audit = { action: 'DELETE', entity: 'department', entityId: id, oldValues: { code: rows[0].code, name: rows[0].name } };
  res.json({ message: 'ok' });
});