import pool from '../config/db.js';
import { asyncHandler } from '../utils/helpers.js';

export const adminSummary = asyncHandler(async (req, res) => {
  const [[u]] = await pool.query('SELECT COUNT(*) AS total, COALESCE(SUM(is_active = 1), 0) AS active FROM users');
  const [[d]] = await pool.query('SELECT COUNT(*) AS total FROM departments');
  const [[a]] = await pool.query('SELECT COUNT(*) AS total FROM audit_logs WHERE DATE(created_at) = CURDATE()');
  const [byRole] = await pool.query(
    `SELECT r.code, COUNT(u.id) AS count
     FROM roles r LEFT JOIN users u ON u.role_id = r.id
     GROUP BY r.id, r.code ORDER BY r.id`
  );
  res.json({
    totalUsers: Number(u.total),
    activeUsers: Number(u.active),
    departments: Number(d.total),
    actionsToday: Number(a.total),
    usersByRole: byRole.map((r) => ({ code: r.code, count: Number(r.count) })),
  });
});