import pool from '../config/db.js';
import { todayStr } from '../utils/dates.js';
import { round2 } from '../utils/values.js';

const WINDOW_DAYS = 90;
const SPEED_LIMIT = Number(process.env.SPEED_LIMIT) || 80;
const SEVERITY_WEIGHT = { minor: 5, moderate: 10, severe: 20 };
const WINDOW = `DATE_SUB(NOW(), INTERVAL ${WINDOW_DAYS} DAY)`;

const index = (rows) => new Map(rows.map((r) => [r.driver_id, r]));

export async function computeScores() {
  const [drivers] = await pool.query(
    `SELECT d.id, d.employee_id, d.status, u.full_name
     FROM drivers d JOIN users u ON u.id = d.user_id WHERE d.status <> 'inactive'`
  );

  const [speeding] = await pool.query(
    `SELECT t.driver_id, COUNT(*) AS n
     FROM gps_positions g
     JOIN trips t ON t.vehicle_id = g.vehicle_id AND t.start_time IS NOT NULL
       AND g.recorded_at >= t.start_time AND g.recorded_at <= COALESCE(t.end_time, NOW())
     WHERE g.speed > ? AND g.recorded_at >= ${WINDOW}
     GROUP BY t.driver_id`,
    [SPEED_LIMIT]
  );
  const [ratings] = await pool.query(
    `SELECT driver_id, AVG(rating) AS avg_rating, COUNT(*) AS reviews
     FROM feedback WHERE driver_id IS NOT NULL AND created_at >= ${WINDOW} GROUP BY driver_id`
  );
  const [accidents] = await pool.query(
    `SELECT driver_id, severity, COUNT(*) AS n
     FROM incidents WHERE driver_id IS NOT NULL AND incident_date >= ${WINDOW} GROUP BY driver_id, severity`
  );
  const [fines] = await pool.query(
    `SELECT driver_id, COUNT(*) AS n
     FROM traffic_fines WHERE driver_id IS NOT NULL AND status <> 'disputed' AND fine_date >= ${WINDOW} GROUP BY driver_id`
  );
  const [inspections] = await pool.query(
    `SELECT t.driver_id, COUNT(*) AS trips,
            SUM(EXISTS(SELECT 1 FROM inspections i WHERE i.trip_id = t.id AND i.inspection_type = 'pre_trip')) AS with_pre
     FROM trips t
     WHERE t.status IN ('in_progress', 'completed') AND t.start_time >= ${WINDOW}
     GROUP BY t.driver_id`
  );

  const speedBy = index(speeding);
  const ratingBy = index(ratings);
  const fineBy = index(fines);
  const inspectBy = index(inspections);
  const accidentBy = new Map();
  accidents.forEach((a) => {
    if (!accidentBy.has(a.driver_id)) accidentBy.set(a.driver_id, { minor: 0, moderate: 0, severe: 0 });
    accidentBy.get(a.driver_id)[a.severity] = Number(a.n);
  });

  const scores = drivers.map((d) => {
    const speedEvents = Number(speedBy.get(d.id)?.n || 0);
    const rating = ratingBy.get(d.id);
    const reviews = Number(rating?.reviews || 0);
    const avgRating = reviews ? round2(Number(rating.avg_rating)) : null;
    const acc = accidentBy.get(d.id) || { minor: 0, moderate: 0, severe: 0 };
    const fineCount = Number(fineBy.get(d.id)?.n || 0);
    const trips = Number(inspectBy.get(d.id)?.trips || 0);
    const withPre = Number(inspectBy.get(d.id)?.with_pre || 0);

    const penalties = {
      speeding: Math.min(speedEvents * 2, 30),
      feedback: avgRating === null ? 0 : round2(Math.min((5 - avgRating) * 5, 20)),
      accidents: Math.min(
        Object.entries(SEVERITY_WEIGHT).reduce((s, [k, w]) => s + w * acc[k], 0),
        35
      ),
      fines: Math.min(fineCount * 3, 15),
      inspection: trips ? round2((1 - withPre / trips) * 15) : 0,
    };
    const total = Object.values(penalties).reduce((s, v) => s + v, 0);

    return {
      driver_id: d.id,
      full_name: d.full_name,
      employee_id: d.employee_id,
      status: d.status,
      score: round2(Math.max(100 - total, 0)),
      details: {
        window_days: WINDOW_DAYS,
        speeding_events: speedEvents,
        avg_rating: avgRating,
        reviews,
        accidents: acc,
        fines: fineCount,
        trips,
        trips_with_inspection: withPre,
        penalties,
      },
    };
  });

  scores.sort((a, b) => b.score - a.score || a.full_name.localeCompare(b.full_name));
  scores.forEach((s, i) => {
    s.rank = i > 0 && scores[i - 1].score === s.score ? scores[i - 1].rank : i + 1;
  });
  return scores;
}

export async function persistScores() {
  const scores = await computeScores();
  const month = todayStr().slice(0, 7);
  for (const s of scores) {
    await pool.query('UPDATE drivers SET safety_score = ? WHERE id = ?', [s.score, s.driver_id]);
    await pool.query(
      `INSERT INTO driver_score_history (driver_id, period_month, score, details) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE score = VALUES(score), details = VALUES(details)`,
      [s.driver_id, month, s.score, JSON.stringify(s.details)]
    );
  }
  return scores;
}