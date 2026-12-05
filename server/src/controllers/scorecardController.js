import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { driverOf } from '../utils/driverLookup.js';
import { computeScores, persistScores } from '../services/scoreService.js';

const history = async (driverId) => {
  const [rows] = await pool.query(
    'SELECT period_month, score, details FROM driver_score_history WHERE driver_id = ? ORDER BY period_month DESC LIMIT 12',
    [driverId]
  );
  return rows.map((r) => ({ period_month: r.period_month, score: Number(r.score), details: r.details }));
};

export const listScores = asyncHandler(async (req, res) => {
  const data = await computeScores();
  res.json({ data, count: data.length });
});

export const myScore = asyncHandler(async (req, res) => {
  const driver = await driverOf(req.user.id);
  const all = await computeScores();
  const mine = all.find((s) => s.driver_id === driver.id);
  if (!mine) throw httpError(404, 'errors.driverProfileMissing');
  res.json({ score: mine, total_drivers: all.length, history: (await history(driver.id)).reverse() });
});

export const driverHistory = asyncHandler(async (req, res) => {
  const driverId = Number(req.params.driverId);
  const all = await computeScores();
  const found = all.find((s) => s.driver_id === driverId);
  if (!found) throw httpError(404, 'errors.notFound');
  res.json({ score: found, total_drivers: all.length, history: (await history(driverId)).reverse() });
});

export const recalculate = asyncHandler(async (req, res) => {
  const data = await persistScores();
  res.locals.audit = { action: 'UPDATE', entity: 'driver_score', newValues: { drivers: data.length } };
  res.json({ count: data.length });
});