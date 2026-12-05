const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;

export function parseJson(value, fallback = []) {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

export function distanceM(a, b) {
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function bearing(a, b) {
  const dLng = rad(b[1] - a[1]);
  const y = Math.sin(dLng) * Math.cos(rad(b[0]));
  const x = Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

// Points are [lat, lng]
export function pointInPolygon(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [yi, xi] = poly[i];
    const [yj, xj] = poly[j];
    const crosses = yi > p[0] !== yj > p[0] && p[1] < ((xj - xi) * (p[0] - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

function toXY(p, origin) {
  return [rad(p[1] - origin[1]) * Math.cos(rad(origin[0])) * R, rad(p[0] - origin[0]) * R];
}

function distanceToSegment(p, a, b) {
  const P = toXY(p, a);
  const B = toXY(b, a);
  const len2 = B[0] ** 2 + B[1] ** 2;
  const t = len2 ? Math.min(Math.max((P[0] * B[0] + P[1] * B[1]) / len2, 0), 1) : 0;
  return Math.hypot(P[0] - t * B[0], P[1] - t * B[1]);
}

export function distanceToRoute(p, pts) {
  let min = Infinity;
  for (let i = 1; i < pts.length; i += 1) min = Math.min(min, distanceToSegment(p, pts[i - 1], pts[i]));
  return min;
}

export function cumulative(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i += 1) cum.push(cum[i - 1] + distanceM(pts[i - 1], pts[i]));
  return cum;
}

export function pointAlong(pts, cum, s) {
  const total = cum[cum.length - 1];
  const d = Math.min(Math.max(s, 0), total);
  let i = 1;
  while (i < cum.length - 1 && cum[i] < d) i += 1;
  const a = pts[i - 1];
  const b = pts[i];
  const f = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
  return { lat: a[0] + (b[0] - a[0]) * f, lng: a[1] + (b[1] - a[1]) * f, heading: bearing(a, b) };
}

export function offsetPoint(p, northM, eastM) {
  return [p[0] + northM / 111320, p[1] + eastM / (111320 * Math.cos(rad(p[0])))];
}