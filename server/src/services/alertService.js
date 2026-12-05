import pool from '../config/db.js';
import { notifyRole, notifyUser } from '../utils/notify.js';

export async function raiseAlert({
  type, severity = 'warning', vehicleId = null, title, message = null, params = null,
  refKey, roles = ['fleet_manager'], userIds = [], link = null,
}) {
  const [r] = await pool.query(
    `INSERT IGNORE INTO alerts (alert_type, severity, vehicle_id, title, message, params, ref_key)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [type, severity, vehicleId, title, message, params ? JSON.stringify(params) : null, refKey]
  );
  if (!r.affectedRows) return false;

  const payload = { title, message, type: severity, link, params };
  for (const role of roles) await notifyRole(role, payload);
  for (const id of userIds) await notifyUser(id, payload);
  return true;
}

export const resolveAlerts = (vehicleId, type) =>
  pool.query('UPDATE alerts SET is_resolved = 1 WHERE vehicle_id = ? AND alert_type = ? AND is_resolved = 0', [vehicleId, type]);