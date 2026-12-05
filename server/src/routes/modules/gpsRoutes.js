import { Router } from 'express';
import { param, query } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { live, history, listRoutes, gpsStats, simulateDeviation } from '../../controllers/gpsController.js';

export const basePath = '/gps';

const router = Router();
const VIEW = [ROLES.ADMIN, ROLES.FLEET_MANAGER];

router.use(authenticate);

router.get('/live', authorize(...VIEW), live);
router.get('/stats', authorize(...VIEW), gpsStats);
router.get('/routes', authorize(...VIEW), listRoutes);
router.get(
  '/history',
  authorize(...VIEW),
  [
    query('vehicle_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
    query('trip_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
    query('from').optional({ values: 'falsy' }).isISO8601().withMessage('validation.invalid'),
    query('to').optional({ values: 'falsy' }).isISO8601().withMessage('validation.invalid'),
    validate,
  ],
  history
);
router.post('/simulate-deviation/:vehicleId', authorize(...VIEW), [param('vehicleId').isInt(), validate], simulateDeviation);

export default router;