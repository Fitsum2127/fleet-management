import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { parseJson } from '../services/geoMath.js';
import { runDailyChecks } from '../jobs/alertJobs.js';

const BASE = `
  SELECT a.*, v.plate_number
  FROM alerts a LEFT JOIN vehicles v ON v.id = a.vehicle_id`;

const decorate = (a) => ({ ...a, params: parseJson(a.params, {}), is_resolved: !!a.is_resolved });

export const listAlerts = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, type, severity, resolved, vehicle_id, from, to } = req.query;
  const where = [];
  const params = [];

  if (q) { where.push('(v.plate_number LIKE ? OR a.alert_type LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
  if (type) { where.push('a.alert_type IN (?)'); params.push(String(type).split(',')); }
  if (severity) { where.push('a.severity = ?'); params.push(severity); }
  if (resolved === '0' || resolved === '1') { where.push('a.is_resolved = ?'); params.push(Number(resolved)); }
  if (vehicle_id) { where.push('a.vehicle_id = ?'); params.push(vehicle_id); }
  if (from) { where.push('a.created_at >= ?'); params.push(`${from} 00:00:00`); }
  if (to) { where.push('a.created_at <= ?'); params.push(`${to} 23:59:59`); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM alerts a LEFT JOIN vehicles v ON v.id = a.vehicle_id ${w}`, params);
  const [rows] = await pool.query(
    `${BASE} ${w} ORDER BY a.is_resolved ASC, a.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows.map(decorate), Number(total), { page, limit }));
});

export const alertStats = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT alert_type, severity, COUNT(*) AS n FROM alerts WHERE is_resolved = 0 GROUP BY alert_type, severity'
  );
  const byType = {};
  let total = 0;
  rows.forEach((r) => {
    byType[r.alert_type] = (byType[r.alert_type] || 0) + Number(r.n);
    total += Number(r.n);
  });
  const [[danger]] = await pool.query("SELECT COUNT(*) AS n FROM alerts WHERE is_resolved = 0 AND severity = 'danger'");
  res.json({ open: total, danger: Number(danger.n), byType });
});

export const resolveAlert = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [r] = await pool.query('UPDATE alerts SET is_resolved = 1 WHERE id = ? AND is_resolved = 0', [id]);
  if (!r.affectedRows) throw httpError(409, 'errors.invalidState');

  res.locals.audit = { action: 'UPDATE', entity: 'alert', entityId: id, oldValues: { is_resolved: false }, newValues: { is_resolved: true } };
  res.json({ message: 'ok' });
});

export const resolveMany = asyncHandler(async (req, res) => {
  const types = String(req.body.alert_type || '').split(',').filter(Boolean);
  const [r] = types.length
    ? await pool.query('UPDATE alerts SET is_resolved = 1 WHERE is_resolved = 0 AND alert_type IN (?)', [types])
    : await pool.query('UPDATE alerts SET is_resolved = 1 WHERE is_resolved = 0');

  res.locals.audit = { action: 'UPDATE', entity: 'alert', newValues: { resolved: r.affectedRows, types } };
  res.json({ resolved: r.affectedRows });
});

export const deleteAlert = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT alert_type, is_resolved FROM alerts WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  if (!rows[0].is_resolved) throw httpError(409, 'errors.invalidState');

  await pool.query('DELETE FROM alerts WHERE id = ?', [id]);
  res.locals.audit = { action: 'DELETE', entity: 'alert', entityId: id, oldValues: { alert_type: rows[0].alert_type } };
  res.json({ message: 'ok' });
});

export const runChecks = asyncHandler(async (req, res) => {
  const results = await runDailyChecks();
  res.locals.audit = { action: 'UPDATE', entity: 'alert', newValues: { run_checks: true } };
  res.json({ results });
});