import { Router } from 'express';
import { body, param, query } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { upload } from '../../middleware/upload.js';
import {
  listFines, fineStats, getFine, resolveForForm, createFine, updateFine, setFineStatus, disputeFine, deleteFine,
} from '../../controllers/fineController.js';

export const basePath = '/fines';

const router = Router();
const MANAGE = [ROLES.ADMIN, ROLES.FLEET_MANAGER];
const VIEW = [...MANAGE, ROLES.FINANCE, ROLES.DRIVER];

const rules = [
  body('vehicle_id').isInt({ min: 1 }).withMessage('validation.required'),
  body('fine_date').isISO8601().withMessage('validation.required'),
  body('location').optional({ values: 'falsy' }).trim().isLength({ max: 200 }).withMessage('validation.invalid'),
  body('description').optional({ values: 'falsy' }).trim().isLength({ max: 300 }).withMessage('validation.invalid'),
  body('amount').isFloat({ min: 0.01 }).withMessage('validation.invalid'),
  body('driver_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
];

router.use(authenticate);

router.get('/stats', authorize(...MANAGE, ROLES.FINANCE), fineStats);
router.get(
  '/resolve-driver',
  authorize(...MANAGE),
  [query('vehicle_id').isInt({ min: 1 }).withMessage('validation.required'), query('fine_date').isISO8601().withMessage('validation.required'), validate],
  resolveForForm
);

router.get('/', authorize(...VIEW), listFines);
router.get('/:id', authorize(...VIEW), [param('id').isInt(), validate], getFine);

router.post('/', authorize(...MANAGE), upload('fines').single('receipt'), rules, validate, createFine);
router.put('/:id', authorize(...MANAGE), [param('id').isInt(), ...rules, validate], updateFine);

router.patch(
  '/:id/status',
  authorize(...MANAGE, ROLES.FINANCE),
  upload('fines').single('receipt'),
  [param('id').isInt(), body('status').isIn(['unpaid', 'paid', 'disputed']).withMessage('validation.invalid')],
  validate,
  setFineStatus
);

router.post(
  '/:id/dispute',
  authorize(ROLES.DRIVER),
  [param('id').isInt(), body('reason').optional({ values: 'falsy' }).trim().isLength({ max: 300 }).withMessage('validation.invalid'), validate],
  disputeFine
);

router.delete('/:id', authorize(...MANAGE), [param('id').isInt(), validate], deleteFine);

export default router;