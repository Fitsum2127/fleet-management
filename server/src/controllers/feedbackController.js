import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { notifyRole } from '../utils/notify.js';
import { driverOf } from '../utils/driverLookup.js';
import { round2 } from '../utils/values.js';

const BASE = `
  SELECT f.*, v.plate_number, r.name AS route_name, u.full_name AS driver_name, ru.full_name AS responded_by_name
  FROM feedback f
  LEFT JOIN vehicles v ON v.id = f.vehicle_id
  LEFT JOIN shuttle_routes r ON r.id = f.shuttle_route_id
  LEFT JOIN drivers d ON d.id = f.driver_id
  LEFT JOIN users u ON u.id = d.user_id
  LEFT JOIN users ru ON ru.id = f.responded_by`;

const COUNT = `
  SELECT COUNT(*) AS total
  FROM feedback f
  LEFT JOIN vehicles v ON v.id = f.vehicle_id
  LEFT JOIN drivers d ON d.id = f.driver_id
  LEFT JOIN users u ON u.id = d.user_id`;

async function responsibleDriver(vehicleId) {
  const [trip] = await pool.query(
    "SELECT driver_id FROM trips WHERE vehicle_id = ? AND status = 'in_progress' ORDER BY id DESC LIMIT 1",
    [vehicleId]
  );
  if (trip.length) return trip[0].driver_id;
  const [assigned] = await pool.query('SELECT id FROM drivers WHERE assigned_vehicle_id = ? LIMIT 1', [vehicleId]);
  return assigned.length ? assigned[0].id : null;
}

export const publicTargets = asyncHandler(async (req, res) => {
  const [vehicles] = await pool.query(
    "SELECT id, plate_number, make, model, vehicle_type FROM vehicles WHERE status <> 'out_of_service' ORDER BY plate_number"
  );
  const [routes] = await pool.query('SELECT id, name, origin, destination FROM shuttle_routes WHERE is_active = 1 ORDER BY name');
  res.json({ vehicles, routes });
});

export const submitFeedback = asyncHandler(async (req, res) => {
  const b = req.body;
  if (!b.vehicle_id && !b.shuttle_route_id) throw httpError(422, 'errors.validation');

  let vehicleId = b.vehicle_id ? Number(b.vehicle_id) : null;
  if (vehicleId) {
    const [v] = await pool.query('SELECT id FROM vehicles WHERE id = ?', [vehicleId]);
    if (!v.length) throw httpError(404, 'errors.notFound');
  }
  if (b.shuttle_route_id) {
    const [r] = await pool.query('SELECT id FROM shuttle_routes WHERE id = ?', [b.shuttle_route_id]);
    if (!r.length) throw httpError(404, 'errors.notFound');
  }

  const driverId = vehicleId ? await responsibleDriver(vehicleId) : null;
  const [ins] = await pool.query(
    `INSERT INTO feedback (vehicle_id, shuttle_route_id, driver_id, rating, category, comment, contact)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [vehicleId, b.shuttle_route_id || null, driverId, b.rating, b.category || 'other', b.comment || null, b.contact || null]
  );

  if (Number(b.rating) <= 2) {
    let plate = '';
    if (vehicleId) {
      const [[v]] = await pool.query('SELECT plate_number FROM vehicles WHERE id = ?', [vehicleId]);
      plate = v?.plate_number || '';
    }
    await notifyRole('fleet_manager', {
      title: 'notif.lowRating', message: 'notif.lowRatingMsg', type: 'warning', link: '/feedback',
      params: { rating: Number(b.rating), plate, category: b.category || 'other' },
    });
  }

  res.locals.audit = {
    action: 'CREATE', entity: 'feedback', entityId: ins.insertId, userName: 'Public',
    newValues: { vehicle_id: vehicleId, shuttle_route_id: b.shuttle_route_id || null, rating: Number(b.rating), category: b.category || 'other' },
  };
  res.status(201).json({ id: ins.insertId });
});

export const listFeedback = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, status, category, rating, vehicle_id, driver_id, from, to } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(f.comment LIKE ? OR v.plate_number LIKE ? OR u.full_name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (status) { where.push('f.status = ?'); params.push(status); }
  if (category) { where.push('f.category = ?'); params.push(category); }
  if (rating) { where.push('f.rating = ?'); params.push(rating); }
  if (vehicle_id) { where.push('f.vehicle_id = ?'); params.push(vehicle_id); }
  if (driver_id) { where.push('f.driver_id = ?'); params.push(driver_id); }
  if (from) { where.push('f.created_at >= ?'); params.push(`${from} 00:00:00`); }
  if (to) { where.push('f.created_at <= ?'); params.push(`${to} 23:59:59`); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`${COUNT} ${w}`, params);
  const [rows] = await pool.query(
    `${BASE} ${w} ORDER BY FIELD(f.status, 'new', 'reviewed', 'closed'), f.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows, Number(total), { page, limit }));
});

export const feedbackStats = asyncHandler(async (req, res) => {
  const [[overall]] = await pool.query('SELECT COUNT(*) AS total, ROUND(AVG(rating), 2) AS avg_rating FROM feedback');
  const [byStatus] = await pool.query('SELECT status, COUNT(*) AS count FROM feedback GROUP BY status');
  const [byCategory] = await pool.query('SELECT category, COUNT(*) AS count, ROUND(AVG(rating), 2) AS avg_rating FROM feedback GROUP BY category');
  const [byRating] = await pool.query('SELECT rating, COUNT(*) AS count FROM feedback GROUP BY rating ORDER BY rating');
  const [byDriver] = await pool.query(
    `SELECT d.id AS driver_id, u.full_name, ROUND(AVG(f.rating), 2) AS avg_rating, COUNT(*) AS reviews
     FROM feedback f JOIN drivers d ON d.id = f.driver_id JOIN users u ON u.id = d.user_id
     GROUP BY d.id, u.full_name ORDER BY avg_rating DESC`
  );

  const status = { new: 0, reviewed: 0, closed: 0 };
  byStatus.forEach((r) => { status[r.status] = Number(r.count); });
  res.json({
    total: Number(overall.total),
    avg_rating: overall.avg_rating === null ? null : Number(overall.avg_rating),
    byStatus: status,
    byCategory: byCategory.map((r) => ({ category: r.category, count: Number(r.count), avg_rating: Number(r.avg_rating) })),
    byRating: byRating.map((r) => ({ rating: r.rating, count: Number(r.count) })),
    byDriver: byDriver.map((r) => ({ driver_id: r.driver_id, full_name: r.full_name, avg_rating: Number(r.avg_rating), reviews: Number(r.reviews) })),
  });
});

export const myFeedback = asyncHandler(async (req, res) => {
  const driver = await driverOf(req.user.id);
  const [[agg]] = await pool.query('SELECT COUNT(*) AS reviews, AVG(rating) AS avg_rating FROM feedback WHERE driver_id = ?', [driver.id]);
  const [dist] = await pool.query('SELECT rating, COUNT(*) AS count FROM feedback WHERE driver_id = ? GROUP BY rating ORDER BY rating', [driver.id]);
  const [recent] = await pool.query(
    `SELECT id, rating, category, comment, created_at FROM feedback
     WHERE driver_id = ? AND comment IS NOT NULL ORDER BY id DESC LIMIT 10`,
    [driver.id]
  );
  res.json({
    reviews: Number(agg.reviews),
    avg_rating: agg.avg_rating === null ? null : round2(Number(agg.avg_rating)),
    distribution: dist.map((r) => ({ rating: r.rating, count: Number(r.count) })),
    recent,
  });
});

export const respondFeedback = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { response, status } = req.body;
  const [rows] = await pool.query('SELECT * FROM feedback WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await pool.query('UPDATE feedback SET response = ?, status = ?, responded_by = ? WHERE id = ?', [
    response || rows[0].response, status, req.user.id, id,
  ]);
  res.locals.audit = {
    action: 'UPDATE', entity: 'feedback', entityId: id,
    oldValues: { status: rows[0].status, response: rows[0].response }, newValues: { status, response: response || rows[0].response },
  };
  res.json({ message: 'ok' });
});

export const deleteFeedback = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM feedback WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await pool.query('DELETE FROM feedback WHERE id = ?', [id]);
  res.locals.audit = {
    action: 'DELETE', entity: 'feedback', entityId: id,
    oldValues: { vehicle_id: rows[0].vehicle_id, rating: rows[0].rating, category: rows[0].category },
  };
  res.json({ message: 'ok' });
});