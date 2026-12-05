import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { httpError } from '../utils/helpers.js';
import { notifyUser } from '../utils/notify.js';

const defaultPerDiem = () => Number(process.env.PER_DIEM_RATE) || 600;

export async function createGatePass(conn, { tripId, vehicleId, driverId, tripDate, returnDate }) {
  const validFrom = `${tripDate} 00:00:00`;
  const expiresAt = `${returnDate} 23:59:59`;
  const code = `GP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const [r] = await conn.query(
    `INSERT INTO gate_passes (trip_id, vehicle_id, driver_id, code, token, valid_from, expires_at)
     VALUES (?, ?, ?, ?, 'pending', ?, ?)`,
    [tripId, vehicleId, driverId, code, validFrom, expiresAt]
  );

  const graceSeconds = 3 * 24 * 3600;
  const seconds = Math.max(
    Math.floor((new Date(`${returnDate}T23:59:59`).getTime() - Date.now()) / 1000),
    60
  ) + graceSeconds;

  const token = jwt.sign({ typ: 'gate_pass', gp: r.insertId, code }, process.env.JWT_SECRET, { expiresIn: seconds });
  await conn.query('UPDATE gate_passes SET token = ? WHERE id = ?', [token, r.insertId]);
  return { id: r.insertId, code, token, valid_from: validFrom, expires_at: expiresAt };
}

export async function startTrip(conn, tripId, odometer = null) {
  const [[trip]] = await conn.query('SELECT * FROM trips WHERE id = ? FOR UPDATE', [tripId]);
  if (!trip) throw httpError(404, 'errors.notFound');
  if (trip.status !== 'scheduled') return { started: false, trip };

  const [[vehicle]] = await conn.query('SELECT current_odometer, status FROM vehicles WHERE id = ? FOR UPDATE', [trip.vehicle_id]);
  if (['under_maintenance', 'out_of_service'].includes(vehicle.status)) throw httpError(400, 'errors.vehicleBlocked');

  const current = Number(vehicle.current_odometer);
  const start = odometer === null || odometer === undefined ? current : Number(odometer);
  if (!Number.isFinite(start) || start < current) throw httpError(400, 'errors.odometerLower');

  await conn.query("UPDATE trips SET status = 'in_progress', start_time = NOW(), start_odometer = ? WHERE id = ?", [start, tripId]);
  await conn.query("UPDATE trip_requests SET status = 'in_progress' WHERE id = ?", [trip.request_id]);
  await conn.query("UPDATE vehicles SET status = 'in_use', current_odometer = ? WHERE id = ?", [start, trip.vehicle_id]);
  return { started: true, trip };
}

export async function completeTrip(conn, tripId, { endOdometer, passengers = null, notes = null }) {
  const [[trip]] = await conn.query('SELECT * FROM trips WHERE id = ? FOR UPDATE', [tripId]);
  if (!trip) throw httpError(404, 'errors.notFound');
  if (trip.status !== 'in_progress') return { completed: false, trip };

  const end = Number(endOdometer);
  const start = Number(trip.start_odometer ?? end);
  if (!Number.isFinite(end) || end < start) throw httpError(400, 'errors.odometerLower');
  const distance = end - start;

  await conn.query(
    `UPDATE trips
     SET status = 'completed', end_time = NOW(), end_odometer = ?, distance = ?,
         passengers = COALESCE(?, passengers), notes = COALESCE(?, notes)
     WHERE id = ?`,
    [end, distance, passengers, notes, tripId]
  );
  await conn.query("UPDATE trip_requests SET status = 'completed' WHERE id = ?", [trip.request_id]);
  await conn.query(
    `UPDATE vehicles
     SET status = IF(status = 'in_use', 'available', status), current_odometer = GREATEST(current_odometer, ?)
     WHERE id = ?`,
    [end, trip.vehicle_id]
  );

  const [[request]] = await conn.query(
    'SELECT *, DATEDIFF(return_date, trip_date) + 1 AS days FROM trip_requests WHERE id = ?',
    [trip.request_id]
  );

  if (request.trip_type === 'field' || Number(request.days) > 1) {
    const [existing] = await conn.query('SELECT id FROM per_diems WHERE trip_id = ? LIMIT 1', [tripId]);
    if (!existing.length) {
      const [[custom]] = await conn.query('SELECT rate FROM per_diem_rates WHERE destination = ?', [request.destination.trim()]);
      const rate = custom ? Number(custom.rate) : defaultPerDiem();
      const days = Number(request.days);
      await conn.query(
        'INSERT INTO per_diems (driver_id, trip_id, destination, days, rate, amount) VALUES (?, ?, ?, ?, ?, ?)',
        [trip.driver_id, tripId, request.destination, days, rate, rate * days]
      );
    }
  }

  await notifyUser(
    request.requester_id,
    {
      title: 'notif.tripCompleted',
      message: 'notif.tripCompletedMsg',
      type: 'success',
      link: `/trip-requests/${request.id}`,
      params: { request_no: request.request_no, distance },
    },
    conn
  );
  return { completed: true, distance, trip };
}