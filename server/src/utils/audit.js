import pool from '../config/db.js';

export async function logAudit({ req, userId, userName, action, entity, entityId, oldValues, newValues }) {
  try {
    const user = req?.user;
    const ip = req
      ? (req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket?.remoteAddress || null)
      : null;
    await pool.query(
      `INSERT INTO audit_logs (user_id, user_name, action, entity, entity_id, old_values, new_values, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId ?? user?.id ?? null,
        userName ?? user?.full_name ?? null,
        action,
        entity,
        entityId != null ? String(entityId) : null,
        oldValues ? JSON.stringify(oldValues) : null,
        newValues ? JSON.stringify(newValues) : null,
        ip,
      ]
    );
  } catch (err) {
    console.error('Audit log failed:', err.message);
  }
}