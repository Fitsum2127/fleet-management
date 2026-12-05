import { Router } from 'express';
import { body, param, query } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { listShifts, weeklySummary, createShift, updateShift, deleteShift } from '../../controllers/shiftController.js';

export const basePath = '/shifts';

const router = Router();
const DATE = { format: 'YYYY-MM-DD', strictMode: true };
const MANAGE = [ROLES.ADMIN, ROLES.FLEET_MANAGER];
const VIEW = [...MANAGE, ROLES.FINANCE, ROLES.DRIVER];

const rules = [
  body('driver_id').isInt({ min: 1 }).withMessage('validation.required'),
  body('shift_date').isDate(DATE).withMessage('validation.required'),
  body('start_time').isTime({ hourFormat: 'hour24' }).withMessage('validation.required'),
  body('end_time').isTime({ hourFormat: 'hour24' }).withMessage('validation.required'),
  body('notes').optional({ values: 'falsy' }).trim().isLength({ max: 255 }).withMessage('validation.invalid'),
];

router.use(authenticate);

router.get(
  '/weekly',
  authorize(...VIEW),
  [query('week_start').optional({ values: 'falsy' }).isDate(DATE).withMessage('validation.invalid'), validate],
  weeklySummary
);
router.get('/', authorize(...VIEW), listShifts);

router.post('/', authorize(...MANAGE), [...rules, validate], createShift);
router.put('/:id', authorize(...MANAGE), [param('id').isInt(), ...rules, validate], updateShift);
router.delete('/:id', authorize(...MANAGE), [param('id').isInt(), validate], deleteShift);

export default router;