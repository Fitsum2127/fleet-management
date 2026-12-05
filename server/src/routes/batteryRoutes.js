import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  listBatteries, batteryStats, getBattery, createBattery, updateBattery,
  installBattery, removeBattery, deleteBattery,
} from '../../controllers/batteryController.js';

export const basePath = '/batteries';

const router = Router();
const DATE = { format: 'YYYY-MM-DD', strictMode: true };

const VIEW = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.MECHANIC, ROLES.STOREKEEPER];
const STOCK = [ROLES.ADMIN, ROLES.MECHANIC, ROLES.STOREKEEPER];
const FIT = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.MECHANIC];

const rules = [
  body('serial_number').trim().notEmpty().withMessage('validation.required').isLength({ max: 60 }).withMessage('validation.invalid'),
  body('brand').optional({ values: 'falsy' }).trim().isLength({ max: 60 }).withMessage('validation.invalid'),
  body('purchase_date').optional({ values: 'falsy' }).isDate(DATE).withMessage('validation.invalid'),
  body('warranty_end').optional({ values: 'falsy' }).isDate(DATE).withMessage('validation.invalid'),
  body('replace_after_months').optional({ values: 'falsy' }).isInt({ min: 1, max: 120 }).withMessage('validation.invalid'),
  body('cost').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('validation.invalid'),
];

router.use(authenticate);

router.get('/stats', authorize(...VIEW), batteryStats);
router.get('/', authorize(...VIEW), listBatteries);
router.post('/', authorize(...STOCK), [...rules, validate], createBattery);

router.get('/:id', authorize(...VIEW), [param('id').isInt(), validate], getBattery);
router.put('/:id', authorize(...STOCK), [param('id').isInt(), ...rules, validate], updateBattery);
router.delete('/:id', authorize(...STOCK), [param('id').isInt(), validate], deleteBattery);

router.post(
  '/:id/install',
  authorize(...FIT),
  [
    param('id').isInt(),
    body('vehicle_id').isInt({ min: 1 }).withMessage('validation.required'),
    body('installed_date').optional({ values: 'falsy' }).isDate(DATE).withMessage('validation.invalid'),
    validate,
  ],
  installBattery
);

router.post(
  '/:id/remove',
  authorize(...FIT),
  [param('id').isInt(), body('status').isIn(['replaced', 'disposed', 'in_stock']).withMessage('validation.invalid'), validate],
  removeBattery
);

export default router;