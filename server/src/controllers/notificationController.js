import pool from '../config/db.js';
import { asyncHandler } from '../utils/helpers.js';

export const myNotifications = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30',
    [req.user.id]
  );
  const [[{ unread }]] = await pool.query(
    'SELECT COUNT(*) AS unread FROM notifications WHERE user_id = ? AND is_read = 0',
    [req.user.id]
  );
  res.json({ data: rows, unread: Number(unread) });
});

export const markRead = asyncHandler(async (req, res) => {
  await pool.query('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [
    req.params.id, req.user.id,
  ]);
  res.json({ message: 'ok' });
});

export const markAllRead = asyncHandler(async (req, res) => {
  await pool.query('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.id]);
  res.json({ message: 'ok' });
});