import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { flag } from '../utils/values.js';
import { parseJson } from '../services/geoMath.js';
import { invalidateGeofences } from '../services/gpsService.js';

const BASE = `
  SELECT g.*, v.plate_number, u.full_name AS created_by_name
  FROM geofences g
  LEFT JOIN vehicles v ON v.id = g.vehicle_id
  LEFT JOIN users u ON u.id = g.created_by`;

const hhmm = (t) => (t ? String(t).slice(0, 5) : null);

const decorate = (g) => ({
  ...g,
  polygon: parseJson(g.polygon),
  is_active: !!g.is_active,
  allowed_start: hhmm(g.allowed_start),
  allowed_end: hhmm(g.allowed_end),
});

function normalize(body) {
  const raw = Array.isArray(body.polygon) ? body.polygon : [];
  const pts = raw.map((p) => (Array.isArray(p) ? [Number(p[0]), Number(p[1])] : [NaN, NaN]));
  if (pts.some((p) => Number.isNaN(p[0]) || Number.isNaN(p[1]) || Math.abs(p[0]) > 90 || Math.abs(p[1]) > 180)) {
    throw httpError(422, 'errors.validation');
  }
  if (pts.length > 0 && pts.length < 3) throw httpError(422, 'errors.validation');

  const start = body.allowed_start || null;
  const end = body.allowed_end || null;
  if (!!start !== !!end) throw httpError(422, 'errors.validation');
  if (!pts.length && !start) throw httpError(422, 'errors.validation');
  return { pts, start, end };
}

export const listGeofences = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req, { defaultLimit: 20 });
  const { q, vehicle_id, is_active } = req.query;
  const where = [];
  const params = [];

  if (q) { where.push('(g.name LIKE ? OR v.plate_number LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
  if (vehicle_id) { where.push('g.vehicle_id = ?'); params.push(vehicle_id); }
  if (is_active !== undefined && is_active !== '') { where.push('g.is_active = ?'); params.push(flag(is_active)); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM geofences g LEFT JOIN vehicles v ON v.id = g.vehicle_id ${w}`, params);
  const [rows] = await pool.query(`${BASE} ${w} ORDER BY g.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  res.json(paged(rows.map(decorate), Number(total), { page, limit }));
});

export const createGeofence = asyncHandler(async (req, res) => {
  const b = req.body;
  const { pts, start, end } = normalize(b);

  const [r] = await pool.query(
    `INSERT INTO geofences (name, vehicle_id, polygon, allowed_start, allowed_end, is_active, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [b.name.trim(), b.vehicle_id || null, JSON.stringify(pts), start, end, flag(b.is_active, 1), req.user.id]
  );
  invalidateGeofences();
  res.locals.audit = {
    action: 'CREATE', entity: 'geofence', entityId: r.insertId,
    newValues: { name: b.name, vehicle_id: b.vehicle_id || null, points: pts.length, allowed_start: start, allowed_end: end },
  };
  res.status(201).json({ id: r.insertId });
});

export const updateGeofence = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM geofences WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  const b = req.body;
  const { pts, start, end } = normalize(b);
  await pool.query(
    `UPDATE geofences
     SET name = ?, vehicle_id = ?, polygon = ?, allowed_start = ?, allowed_end = ?, is_active = ? WHERE id = ?`,
    [b.name.trim(), b.vehicle_id || null, JSON.stringify(pts), start, end, flag(b.is_active, rows[0].is_active), id]
  );
  invalidateGeofences();
  res.locals.audit = {
    action: 'UPDATE', entity: 'geofence', entityId: id,
    oldValues: { name: rows[0].name, vehicle_id: rows[0].vehicle_id, allowed_start: rows[0].allowed_start, allowed_end: rows[0].allowed_end },
    newValues: { name: b.name, vehicle_id: b.vehicle_id || null, points: pts.length, allowed_start: start, allowed_end: end },
  };
  res.json({ message: 'ok' });
});

export const toggleGeofence = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT is_active FROM geofences WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  const active = flag(req.body.is_active);
  await pool.query('UPDATE geofences SET is_active = ? WHERE id = ?', [active, id]);
  invalidateGeofences();
  res.locals.audit = {
    action: active ? 'ACTIVATE' : 'DEACTIVATE', entity: 'geofence', entityId: id,
    oldValues: { is_active: !!rows[0].is_active }, newValues: { is_active: !!active },
  };
  res.json({ message: 'ok' });
});

export const deleteGeofence = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT name FROM geofences WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await pool.query('DELETE FROM geofences WHERE id = ?', [id]);
  invalidateGeofences();
  res.locals.audit = { action: 'DELETE', entity: 'geofence', entityId: id, oldValues: { name: rows[0].name } };
  res.json({ message: 'ok' });
});