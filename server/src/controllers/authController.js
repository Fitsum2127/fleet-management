import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { USER_SELECT, stripHash } from '../utils/userQuery.js';
import { logAudit } from '../utils/audit.js';

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const [rows] = await pool.query(`${USER_SELECT} WHERE u.email = ?`, [email.toLowerCase().trim()]);
  const user = rows[0];
  const ok = user && (await bcrypt.compare(password, user.password_hash));

  if (!ok) {
    await logAudit({
      req, userId: user?.id ?? null, userName: user?.full_name ?? email,
      action: 'LOGIN_FAILED', entity: 'user', entityId: user?.id,
    });
    throw httpError(401, 'errors.invalidCredentials');
  }
  if (!user.is_active) throw httpError(403, 'errors.accountDisabled');

  await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
  const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  });

  res.locals.audit = {
    action: 'LOGIN', entity: 'user', entityId: user.id, userId: user.id, userName: user.full_name,
  };
  res.json({ token, user: stripHash(user) });
});

export const me = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(`${USER_SELECT} WHERE u.id = ?`, [req.user.id]);
  res.json({ user: stripHash(rows[0]) });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { full_name, phone } = req.body;
  const [rows] = await pool.query('SELECT full_name, phone FROM users WHERE id = ?', [req.user.id]);
  await pool.query('UPDATE users SET full_name = ?, phone = ? WHERE id = ?', [
    full_name.trim(), phone || null, req.user.id,
  ]);
  res.locals.audit = {
    action: 'UPDATE_PROFILE', entity: 'user', entityId: req.user.id,
    oldValues: rows[0], newValues: { full_name: full_name.trim(), phone: phone || null },
  };
  res.json({ message: 'ok' });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const [rows] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  const ok = await bcrypt.compare(currentPassword, rows[0].password_hash);
  if (!ok) throw httpError(400, 'errors.wrongPassword');

  const hash = await bcrypt.hash(newPassword, 10);
  await pool.query('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?', [
    hash, req.user.id,
  ]);
  res.locals.audit = { action: 'CHANGE_PASSWORD', entity: 'user', entityId: req.user.id };
  res.json({ message: 'ok' });
});