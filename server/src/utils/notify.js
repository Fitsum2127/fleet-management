import pool from '../config/db.js';

export async function notifyUser(userId, { title, message = null, type = 'info', link = null, params = null }, conn = pool) {
  await conn.query(
    'INSERT INTO notifications (user_id, title, message, params, type, link) VALUES (?, ?, ?, ?, ?, ?)',
    [userId, title, message, params ? JSON.stringify(params) : null, type, link]
  );
}

export async function notifyRole(roleCode, payload, conn = pool) {
  const [users] = await conn.query(
    `SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = ? AND u.is_active = 1`,
    [roleCode]
  );
  for (const u of users) await notifyUser(u.id, payload, conn);
}