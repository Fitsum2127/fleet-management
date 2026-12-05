import pool from '../config/db.js';
import { httpError } from './helpers.js';

export async function driverOf(userId, conn = pool) {
  const [rows] = await conn.query('SELECT id, assigned_vehicle_id FROM drivers WHERE user_id = ?', [userId]);
  if (!rows.length) throw httpError(404, 'errors.driverProfileMissing');
  return rows[0];
}