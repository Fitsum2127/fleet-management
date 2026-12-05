import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { distanceM, parseJson } from '../services/geoMath.js';
import { forceDeviation, simulatorStatus, SPEED_LIMIT } from '../services/gpsService.js';

export const live = asyncHandler(async (req, res) => {
  const all = req.query.all === '1';
  const [rows] = await pool.query(
    `SELECT v.id AS vehicle_id, v.plate_number, v.make, v.model, v.status, v.vehicle_type,
            g.latitude, g.longitude, g.speed, g.heading, g.recorded_at,
            TIMESTAMPDIFF(SECOND, g.recorded_at, NOW()) AS age_seconds,
            t.id AS trip_id, tr.request_no, tr.destination, du.full_name AS driver_name,
            (SELECT COUNT(*) FROM alerts a
              WHERE a.vehicle_id = v.id AND a.is_resolved = 0
                AND a.alert_type IN ('geofence_exit', 'route_deviation', 'after_hours')) AS open_alerts
     FROM vehicles v
     JOIN gps_positions g ON g.id = (
       SELECT g2.id FROM gps_positions g2 WHERE g2.vehicle_id = v.id ORDER BY g2.recorded_at DESC, g2.id DESC LIMIT 1)
     LEFT JOIN trips t ON t.vehicle_id = v.id AND t.status = 'in_progress'
     LEFT JOIN trip_requests tr ON tr.id = t.request_id
     LEFT JOIN drivers d ON d.id = t.driver_id
     LEFT JOIN users du ON du.id = d.user_id
     ${all ? '' : "WHERE v.status = 'in_use'"}
     ORDER BY v.plate_number`
  );

  res.json({
    speed_limit: SPEED_LIMIT,
    data: rows.map((r) => ({
      ...r,
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      speed: Number(r.speed),
      open_alerts: Number(r.open_alerts),
      age_seconds: Number(r.age_seconds),
      stale: Number(r.age_seconds) > 120,
    })),
  });
});

export const history = asyncHandler(async (req, res) => {
  let vehicleId = Number(req.query.vehicle_id);
  let start = null;
  let end = null;

  if (req.query.trip_id) {
    const [t] = await pool.query('SELECT vehicle_id, start_time, end_time FROM trips WHERE id = ?', [req.query.trip_id]);
    if (!t.length || !t[0].start_time) throw httpError(404, 'errors.notFound');
    vehicleId = t[0].vehicle_id;
    start = t[0].start_time;
    end = t[0].end_time;
  }
  if (!vehicleId) throw httpError(422, 'errors.validation');

  const from = start ? new Date(start) : req.query.from ? new Date(req.query.from) : new Date(Date.now() - 2 * 3600 * 1000);
  const to = end ? new Date(end) : req.query.to ? new Date(req.query.to) : new Date();

  const [rows] = await pool.query(
    `SELECT latitude, longitude, speed, heading, recorded_at
     FROM gps_positions WHERE vehicle_id = ? AND recorded_at BETWEEN ? AND ?
     ORDER BY recorded_at, id LIMIT 3000`,
    [vehicleId, from, to]
  );
  const points = rows.map((r) => ({
    latitude: Number(r.latitude), longitude: Number(r.longitude), speed: Number(r.speed),
    heading: r.heading, recorded_at: r.recorded_at,
  }));

  let distance = 0;
  for (let i = 1; i < points.length; i += 1) {
    distance += distanceM([points[i - 1].latitude, points[i - 1].longitude], [points[i].latitude, points[i].longitude]);
  }
  const speeds = points.map((p) => p.speed);
  res.json({
    vehicle_id: vehicleId,
    points,
    summary: {
      count: points.length,
      max_speed: speeds.length ? Math.max(...speeds) : 0,
      avg_speed: speeds.length ? Math.round((speeds.reduce((s, v) => s + v, 0) / speeds.length) * 10) / 10 : 0,
      distance_km: Math.round((distance / 1000) * 100) / 100,
      speeding_events: speeds.filter((s) => s > SPEED_LIMIT).length,
    },
  });
});

export const listRoutes = asyncHandler(async (req, res) => {
  const [rows] = await pool.query('SELECT id, name, waypoints FROM gps_routes ORDER BY id');
  res.json({ data: rows.map((r) => ({ id: r.id, name: r.name, waypoints: parseJson(r.waypoints) })) });
});

export const gpsStats = asyncHandler(async (req, res) => {
  const [[inUse]] = await pool.query("SELECT COUNT(*) AS n FROM vehicles WHERE status = 'in_use'");
  const [[speeding]] = await pool.query(
    'SELECT COUNT(*) AS n FROM gps_positions WHERE speed > ? AND recorded_at >= CURDATE()',
    [SPEED_LIMIT]
  );
  const [[alerts]] = await pool.query(
    `SELECT COUNT(*) AS n FROM alerts
     WHERE is_resolved = 0 AND alert_type IN ('geofence_exit', 'route_deviation', 'after_hours')`
  );
  res.json({
    vehicles_in_use: Number(inUse.n),
    speeding_today: Number(speeding.n),
    open_alerts: Number(alerts.n),
    speed_limit: SPEED_LIMIT,
    simulator: simulatorStatus(),
  });
});

export const simulateDeviation = asyncHandler(async (req, res) => {
  const ok = forceDeviation(req.params.vehicleId);
  if (!ok) throw httpError(404, 'errors.notFound');
  res.locals.audit = { action: 'UPDATE', entity: 'gps_simulation', entityId: req.params.vehicleId, newValues: { deviation: true } };
  res.json({ message: 'ok' });
});