import pool from '../config/db.js';
import { httpError } from './helpers.js';

export async function assertDriverVehicle(driver, vehicleId, conn = pool) {
  if (vehicleId === driver.assigned_vehicle_id) return;
  const [t] = await conn.query(
    "SELECT id FROM trips WHERE driver_id = ? AND vehicle_id = ? AND status IN ('scheduled', 'in_progress') LIMIT 1",
    [driver.id, vehicleId]
  );
  if (!t.length) throw httpError(403, 'errors.forbidden');
}