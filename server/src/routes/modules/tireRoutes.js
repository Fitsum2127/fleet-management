import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  listTires, tireStats, getTire, createTire, updateTire, mountTire, unmountTire,
  rotateTire, setTireStatus, deleteTire,
} from '../../controllers/tireController.js';

export const basePath = '/tires';

const router = Router();
const DATE = { format: 'YYYY-MM-DD', strictMode: true };
const POSITIONS = ['front_left', 'front_right', 'rear_left', 'rear_right', 'spare'];

const VIEW = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.MECHANIC, ROLES.STOREKEEPER];
const STOCK = [ROLES.ADMIN, ROLES.MECHANIC, ROLES.STOREKEEPER];
const FIT = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.MECHANIC];

const rules = [
  body('serial_number').trim().notEmpty().withMessage('validation.required').isLength({ max: 60 }).withMessage('validation.invalid'),
  body('brand').optional({ values: 'falsy' }).trim().isLength({ max: 60 }).withMessage('validation.invalid'),
  body('size').optional({ values: 'falsy' }).trim().isLength({ max: 30 }).withMessage('validation.invalid'),
  body('purchase_date').optional({ values: 'falsy' }).isDate(DATE).withMessage('validation.invalid'),
  body('cost').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('validation.invalid'),
  body('km_traveled').optional({ values: 'falsy' }).isInt({ min: 0 }).withMessage('validation.invalid'),
  body('tread_depth_mm').optional({ values: 'falsy' }).isFloat({ min: 0, max: 30 }).withMessage('validation.invalid'),
];

router.use(authenticate);

router.get('/stats', authorize(...VIEW), tireStats);
router.get('/', authorize(...VIEW), listTires);
router.post('/', authorize(...STOCK), [...rules, validate], createTire);

router.get('/:id', authorize(...VIEW), [param('id').isInt(), validate], getTire);
router.put('/:id', authorize(...STOCK), [param('id').isInt(), ...rules, validate], updateTire);
router.delete('/:id', authorize(...STOCK), [param('id').isInt(), validate], deleteTire);

router.patch(
  '/:id/status',
  authorize(...STOCK),
  [param('id').isInt(), body('status').isIn(['in_stock', 'worn', 'disposed']).withMessage('validation.invalid'), validate],
  setTireStatus
);

router.post(
  '/:id/mount',
  authorize(...FIT),
  [
    param('id').isInt(),
    body('vehicle_id').isInt({ min: 1 }).withMessage('validation.required'),
    body('position').isIn(POSITIONS).withMessage('validation.invalid'),
    body('odometer').optional({ values: 'falsy' }).isInt({ min: 0 }).withMessage('validation.invalid'),
    validate,
  ],
  mountTire
);

router.post(
  '/:id/unmount',
  authorize(...FIT),
  [
    param('id').isInt(),
    body('condition').optional({ values: 'falsy' }).isIn(['good', 'worn']).withMessage('validation.invalid'),
    body('odometer').optional({ values: 'falsy' }).isInt({ min: 0 }).withMessage('validation.invalid'),
    validate,
  ],
  unmountTire
);

router.post(
  '/:id/rotate',
  authorize(...FIT),
  [param('id').isInt(), body('position').isIn(POSITIONS).withMessage('validation.invalid'), validate],
  rotateTire
);

export default router;