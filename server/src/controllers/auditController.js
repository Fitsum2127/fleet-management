import pool from '../config/db.js';
import { asyncHandler } from '../utils/helpers.js';

export const listAuditLogs = asyncHandler(async (req, res) => {
  const { q, action, entity, from, to, limit } = req.query;
  const where = [];
  const params = [];

  if (action) { where.push('action = ?'); params.push(action); }
  if (entity) { where.push('entity = ?'); params.push(entity); }
  if (from) { where.push('created_at >= ?'); params.push(`${from} 00:00:00`); }
  if (to) { where.push('created_at <= ?'); params.push(`${to} 23:59:59`); }
  if (q) {
    where.push('(user_name LIKE ? OR entity LIKE ? OR entity_id LIKE ? OR ip_address LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }

  const lim = Math.min(parseInt(limit, 10) || 500, 1000);
  const [rows] = await pool.query(
    `SELECT * FROM audit_logs ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY id DESC LIMIT ${lim}`,
    params
  );
  res.json({ data: rows });
});