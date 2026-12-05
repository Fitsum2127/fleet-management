import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { upload } from '../../middleware/upload.js';
import {
  listFuelLogs, getFuelLog, createFuelLog, updateFuelLog, deleteFuelLog,
  listFlags, reviewFlag, efficiency, fuelStats,
} from '../../controllers/fuelController.js';

export const basePath = '/fuel';

const router = Router();
const REPORT = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.FINANCE];
const LIST = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.FINANCE, ROLES.DRIVER];

router.use(authenticate);

router.get('/stats', authorize(...REPORT), fuelStats);
router.get('/efficiency', authorize(...REPORT), efficiency);
router.get('/flags', authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER), listFlags);
router.patch('/flags/:id/review', authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER), [param('id').isInt(), validate], reviewFlag);

router.get('/', authorize(...LIST), listFuelLogs);
router.get('/:id', authorize(...LIST), [param('id').isInt(), validate], getFuelLog);

router.post(
  '/',
  authorize(ROLES.DRIVER, ROLES.FLEET_MANAGER, ROLES.ADMIN),
  upload('fuel').single('receipt'),
  [
    body('vehicle_id').isInt({ min: 1 }).withMessage('validation.required'),
    body('liters').isFloat({ min: 0.1, max: 1000 }).withMessage('validation.invalid'),
    body('price_per_liter').isFloat({ min: 0.01 }).withMessage('validation.invalid'),
    body('odometer').isInt({ min: 0 }).withMessage('validation.required'),
    body('station').optional({ values: 'falsy' }).trim().isLength({ max: 120 }).withMessage('validation.invalid'),
    body('fuel_date').optional({ values: 'falsy' }).isISO8601().withMessage('validation.invalid'),
    body('voucher_code').optional({ values: 'falsy' }).trim().isLength({ max: 30 }).withMessage('validation.invalid'),
    body('driver_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
  ],
  validate,
  createFuelLog
);

router.put(
  '/:id',
  authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.FINANCE),
  upload('fuel').single('receipt'),
  [
    param('id').isInt(),
    body('price_per_liter').optional({ values: 'falsy' }).isFloat({ min: 0.01 }).withMessage('validation.invalid'),
    body('station').optional({ values: 'falsy' }).trim().isLength({ max: 120 }).withMessage('validation.invalid'),
  ],
  validate,
  updateFuelLog
);

router.delete('/:id', authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER), [param('id').isInt(), validate], deleteFuelLog);

export default router;