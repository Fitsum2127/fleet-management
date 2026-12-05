import { Router } from 'express';
import pool from '../../config/db.js';
import { asyncHandler } from '../../utils/helpers.js';

export const basePath = '/public';

const router = Router();

router.get(
  '/stats',
  asyncHandler(async (req, res) => {
    const [[vehicles]] = await pool.query('SELECT COUNT(*) AS n FROM vehicles');
    const [[drivers]] = await pool.query("SELECT COUNT(*) AS n FROM drivers WHERE status = 'active'");
    const [[trips]] = await pool.query("SELECT COUNT(*) AS n, COALESCE(SUM(distance), 0) AS km FROM trips WHERE status = 'completed'");
    const [[routes]] = await pool.query('SELECT COUNT(*) AS n FROM shuttle_routes WHERE is_active = 1');
    const [[departments]] = await pool.query('SELECT COUNT(*) AS n FROM departments');
    const [[rating]] = await pool.query('SELECT ROUND(AVG(rating), 1) AS avg, COUNT(*) AS n FROM feedback');

    res.json({
      vehicles: Number(vehicles.n),
      drivers: Number(drivers.n),
      completed_trips: Number(trips.n),
      total_km: Number(trips.km),
      shuttle_routes: Number(routes.n),
      departments: Number(departments.n),
      avg_rating: rating.avg === null ? null : Number(rating.avg),
      reviews: Number(rating.n),
    });
  })
);

export default router;