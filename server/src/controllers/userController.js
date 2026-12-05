import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
import { asyncHandler, httpError, generatePassword } from '../utils/helpers.js';
import { USER_SELECT, stripHash } from '../utils/userQuery.js';
import { notifyUser } from '../utils/notify.js';

const getUser = async (id) => {
  const [rows] = await pool.query(`${USER_SELECT} WHERE u.id = ?`, [id]);
  return rows[0];
};

const snapshot = (u) => ({
  full_name: u.full_name, email: u.email, phone: u.phone, role: u.role,
  department_id: u.department_id, is_active: !!u.is_active,
});

export const listUsers = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(`${USER_SELECT} ORDER BY u.created_at DESC, u.id DESC`);
  res.json({ data: rows.map(stripHash) });
});

export const createUser = asyncHandler(async (req, res) => {
  const { full_name, email, phone, role_id, department_id, password } = req.body;
  const generated = !password;
  const plain = password || generatePassword();
  const hash = await bcrypt.hash(plain, 10);

  const [result] = await pool.query(
    `INSERT INTO users (full_name, email, phone, password_hash, role_id, department_id, must_change_password)
     VALUES (?, ?, ?, ?, ?, ?, 1)`,
    [full_name.trim(), email.toLowerCase().trim(), phone || null, hash, role_id, department_id || null]
  );

  const created = await getUser(result.insertId);
  await notifyUser(created.id, { title: 'notif.welcome', message: 'notif.welcomeMsg', type: 'success' });

  res.locals.audit = { action: 'CREATE', entity: 'user', entityId: result.insertId, newValues: snapshot(created) };
  res.status(201).json({ id: result.insertId, tempPassword: generated ? plain : null });
});

export const updateUser = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const old = await getUser(id);
  if (!old) throw httpError(404, 'errors.userNotFound');

  const { full_name, email, phone, role_id, department_id } = req.body;
  if (id === req.user.id && Number(role_id) !== old.role_id) {
    throw httpError(400, 'errors.cannotChangeOwnRole');
  }

  await pool.query(
    'UPDATE users SET full_name = ?, email = ?, phone = ?, role_id = ?, department_id = ? WHERE id = ?',
    [full_name.trim(), email.toLowerCase().trim(), phone || null, role_id, department_id || null, id]
  );

  const updated = await getUser(id);
  res.locals.audit = {
    action: 'UPDATE', entity: 'user', entityId: id, oldValues: snapshot(old), newValues: snapshot(updated),
  };
  res.json({ message: 'ok' });
});

export const setUserStatus = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const active = req.body.is_active === true || req.body.is_active === 'true';
  if (id === req.user.id) throw httpError(400, 'errors.cannotDeactivateSelf');

  const old = await getUser(id);
  if (!old) throw httpError(404, 'errors.userNotFound');

  await pool.query('UPDATE users SET is_active = ? WHERE id = ?', [active ? 1 : 0, id]);
  res.locals.audit = {
    action: active ? 'ACTIVATE' : 'DEACTIVATE', entity: 'user', entityId: id,
    oldValues: { is_active: !!old.is_active }, newValues: { is_active: active },
  };
  res.json({ message: 'ok' });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const old = await getUser(id);
  if (!old) throw httpError(404, 'errors.userNotFound');

  const plain = generatePassword();
  const hash = await bcrypt.hash(plain, 10);
  await pool.query('UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?', [hash, id]);

  res.locals.audit = { action: 'RESET_PASSWORD', entity: 'user', entityId: id };
  res.json({ tempPassword: plain });
});