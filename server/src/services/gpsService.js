import pool from '../config/db.js';
import { raiseAlert, resolveAlerts } from './alertService.js';
import { cumulative, distanceToRoute, offsetPoint, parseJson, pointAlong, pointInPolygon } from './geoMath.js';

const INTERVAL_MS = Number(process.env.GPS_INTERVAL_MS) || 5000;
const DEVIATION_M = Number(process.env.GPS_DEVIATION_M) || 250;
export const SPEED_LIMIT = Number(process.env.SPEED_LIMIT) || 80;

// Approximate coordinates around Hawassa. Edit the gps_routes table to change them.
export const DEFAULT_ROUTES = [
  {
    name: 'Main Campus - Institute of Technology',
    waypoints: [[7.054, 38.501], [7.0552, 38.503], [7.0566, 38.5052], [7.0578, 38.5071], [7.0585, 38.5082]],
  },
  {
    name: 'Main Campus - Referral Hospital',
    waypoints: [[7.054, 38.501], [7.056, 38.5], [7.0585, 38.4985], [7.0608, 38.4972], [7.0625, 38.496]],
  },
  {
    name: 'Main Campus - Agriculture Campus',
    waypoints: [[7.054, 38.501], [7.052, 38.5004], [7.0495, 38.4998], [7.0478, 38.4994], [7.0465, 38.499]],
  },
  {
    name: 'City Center Loop',
    waypoints: [[7.0625, 38.496], [7.064, 38.49], [7.0638, 38.483], [7.0621, 38.4763], [7.059, 38.479], [7.057, 38.487], [7.056, 38.495]],
  },
];

const ALERTS = {
  route_deviation: { title: 'notif.routeDeviation', message: 'notif.routeDeviationMsg', severity: 'warning' },
  geofence_exit: { title: 'notif.geofenceExit', message: 'notif.geofenceExitMsg', severity: 'danger' },
  after_hours: { title: 'notif.afterHours', message: 'notif.afterHoursMsg', severity: 'warning' },
};

let routeCache = { at: 0, list: [] };
let fenceCache = { at: 0, list: [] };
const vehicleState = new Map();
const violations = new Map();
let timer = null;
let running = false;

export async function ensureDefaultRoutes() {
  const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM gps_routes');
  if (Number(n) > 0) return;
  for (const r of DEFAULT_ROUTES) {
    await pool.query('INSERT INTO gps_routes (name, waypoints) VALUES (?, ?)', [r.name, JSON.stringify(r.waypoints)]);
  }
}

export const invalidateGeofences = () => { fenceCache.at = 0; };
export const invalidateRoutes = () => { routeCache.at = 0; };

async function getRoutes() {
  if (Date.now() - routeCache.at > 60000 || !routeCache.list.length) {
    const [rows] = await pool.query('SELECT id, name, waypoints FROM gps_routes ORDER BY id');
    routeCache = {
      at: Date.now(),
      list: rows
        .map((r) => {
          const pts = parseJson(r.waypoints);
          return { id: r.id, name: r.name, pts, cum: cumulative(pts) };
        })
        .filter((r) => r.pts.length >= 2),
    };
  }
  return routeCache.list;
}

async function getGeofences() {
  if (Date.now() - fenceCache.at > 30000) {
    const [rows] = await pool.query(
      'SELECT id, name, vehicle_id, polygon, allowed_start, allowed_end FROM geofences WHERE is_active = 1'
    );
    fenceCache = { at: Date.now(), list: rows.map((g) => ({ ...g, polygon: parseJson(g.polygon) })) };
  }
  return fenceCache.list;
}

const minutes = (t) => {
  const [h, m] = String(t).split(':').map(Number);
  return h * 60 + (m || 0);
};

function withinHours(date, start, end) {
  const now = date.getHours() * 60 + date.getMinutes();
  const s = minutes(start);
  const e = minutes(end);
  return s <= e ? now >= s && now < e : now >= s || now < e;
}

const fire = (type, vehicle, key, params) =>
  raiseAlert({
    type,
    severity: ALERTS[type].severity,
    vehicleId: vehicle.id,
    title: ALERTS[type].title,
    message: ALERTS[type].message,
    params,
    refKey: `${type}-${vehicle.id}-${key}-${Date.now()}`,
    link: '/tracking',
  });

async function track(key, violating, onStart, onEnd) {
  const was = violations.get(key) || false;
  if (violating && !was) {
    violations.set(key, true);
    await onStart();
  } else if (!violating && was) {
    violations.set(key, false);
    if (onEnd) await onEnd();
  }
}

async function evaluate({ vehicle, pos, speed, route }, fences, now) {
  const deviation = distanceToRoute(pos, route.pts);
  await track(
    `dev:${vehicle.id}`,
    deviation > DEVIATION_M,
    () => fire('route_deviation', vehicle, `r${route.id}`, { plate: vehicle.plate_number, route: route.name, meters: Math.round(deviation) }),
    () => resolveAlerts(vehicle.id, 'route_deviation')
  );

  for (const g of fences) {
    if (g.vehicle_id && g.vehicle_id !== vehicle.id) continue;

    if (g.polygon.length >= 3) {
      await track(
        `zone:${vehicle.id}:${g.id}`,
        !pointInPolygon(pos, g.polygon),
        () => fire('geofence_exit', vehicle, `g${g.id}`, { plate: vehicle.plate_number, zone: g.name }),
        () => resolveAlerts(vehicle.id, 'geofence_exit')
      );
    }
    if (g.allowed_start && g.allowed_end) {
      await track(
        `hours:${vehicle.id}:${g.id}`,
        speed > 0 && !withinHours(now, g.allowed_start, g.allowed_end),
        () => fire('after_hours', vehicle, `g${g.id}`, {
          plate: vehicle.plate_number, zone: g.name,
          from: String(g.allowed_start).slice(0, 5), to: String(g.allowed_end).slice(0, 5),
        }),
        () => resolveAlerts(vehicle.id, 'after_hours')
      );
    }
  }
}

async function tick() {
  if (running) return;
  running = true;
  try {
    const routes = await getRoutes();
    if (!routes.length) return;
    const fences = await getGeofences();
    const [vehicles] = await pool.query("SELECT id, plate_number FROM vehicles WHERE status = 'in_use' ORDER BY id");

    const active = new Set(vehicles.map((v) => v.id));
    for (const id of [...vehicleState.keys()]) if (!active.has(id)) vehicleState.delete(id);

    const dt = INTERVAL_MS / 1000;
    const now = new Date();
    const rows = [];
    const moved = [];

    for (const vehicle of vehicles) {
      let st = vehicleState.get(vehicle.id);
      if (!st) {
        const route = routes[vehicle.id % routes.length];
        st = {
          routeId: route.id,
          s: Math.random() * route.cum[route.cum.length - 1],
          dir: Math.random() < 0.5 ? 1 : -1,
          base: 30 + Math.random() * 20,
          drift: 0, driftNorth: 0, driftEast: 0,
        };
        vehicleState.set(vehicle.id, st);
      }
      const route = routes.find((r) => r.id === st.routeId) || routes[0];
      const total = route.cum[route.cum.length - 1];

      st.base = Math.min(Math.max(st.base + (Math.random() - 0.5) * 8, 15), 60);
      const speed = Math.random() < 0.02 ? 82 + Math.random() * 14 : st.base;

      st.s += st.dir * (speed / 3.6) * dt;
      if (st.s >= total) { st.s = total; st.dir = -1; }
      else if (st.s <= 0) { st.s = 0; st.dir = 1; }

      const p = pointAlong(route.pts, route.cum, st.s);
      let pos = offsetPoint([p.lat, p.lng], (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20);

      if (st.drift > 0) {
        pos = offsetPoint(pos, st.driftNorth, st.driftEast);
        st.drift -= 1;
      } else if (Math.random() < 0.002) {
        st.drift = 8;
        st.driftNorth = 450 + Math.random() * 200;
        st.driftEast = 0;
      }

      const heading = st.dir === 1 ? p.heading : (p.heading + 180) % 360;
      rows.push([vehicle.id, pos[0].toFixed(7), pos[1].toFixed(7), speed.toFixed(1), Math.round(heading)]);
      moved.push({ vehicle, pos, speed, route });
    }

    if (rows.length) {
      await pool.query('INSERT INTO gps_positions (vehicle_id, latitude, longitude, speed, heading) VALUES ?', [rows]);
    }
    for (const m of moved) await evaluate(m, fences, now);
  } catch (err) {
    console.error('GPS simulator error:', err.message);
  } finally {
    running = false;
  }
}

export function forceDeviation(vehicleId) {
  const st = vehicleState.get(Number(vehicleId));
  if (!st) return false;
  st.drift = 10;
  st.driftNorth = 1200;
  st.driftEast = 1200;
  return true;
}

export const simulatorStatus = () => ({ running: !!timer, tracked: vehicleState.size, interval_ms: INTERVAL_MS });

export async function startSimulator() {
  if (timer) return;
  await ensureDefaultRoutes();
  timer = setInterval(tick, INTERVAL_MS);
  console.log(`🛰  GPS simulator started (every ${INTERVAL_MS / 1000}s)`);
}

export function stopSimulator() {
  if (timer) clearInterval(timer);
  timer = null;
}