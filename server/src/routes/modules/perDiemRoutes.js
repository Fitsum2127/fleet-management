import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  listPerDiems, perDiemStats, createPerDiem, updatePerDiem, decidePerDiem, payPerDiem, deletePerDiem,
  listRates, saveRate, deleteRate,
} from '../../controllers/perDiemController.js';

export const basePath = '/per-diem';

const router = Router();
const MONEY = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.FINANCE];
const FINANCE = [ROLES.ADMIN, ROLES.FINANCE];

const rules = [
  body('destination').optional({ values: 'falsy' }).trim().isLength({ max: 150 }).withMessage('validation.invalid'),
  body('days').isFloat({ min: 0.5, max: 365 }).withMessage('validation.invalid'),
  body('rate').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('validation.invalid'),
  body('note').optional({ values: 'falsy' }).trim().isLength({ max: 255 }).withMessage('validation.invalid'),
];

router.use(authenticate);

router.get('/stats', authorize(...MONEY), perDiemStats);

router.get('/rates', authorize(...MONEY), listRates);
router.post(
  '/rates',
  authorize(...FINANCE),
  [body('destination').trim().notEmpty().withMessage('validation.required').isLength({ max: 150 }).withMessage('validation.invalid'), body('rate').isFloat({ min: 0 }).withMessage('validation.invalid'), validate],
  saveRate
);
router.delete('/rates/:id', authorize(...FINANCE), [param('id').isInt(), validate], deleteRate);

router.get('/', authorize(...MONEY, ROLES.DRIVER), listPerDiems);

router.post(
  '/',
  authorize(...MONEY),
  [body('driver_id').isInt({ min: 1 }).withMessage('validation.required'), body('trip_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'), ...rules, validate],
  createPerDiem
);
router.put('/:id', authorize(...MONEY), [param('id').isInt(), ...rules, validate], updatePerDiem);

router.patch(
  '/:id/decision',
  authorize(...FINANCE),
  [
    param('id').isInt(),
    body('decision').isIn(['approve', 'reject']).withMessage('validation.invalid'),
    body('note').optional({ values: 'falsy' }).trim().isLength({ max: 255 }).withMessage('validation.invalid'),
    validate,
  ],
  decidePerDiem
);
router.post('/:id/pay', authorize(...FINANCE), [param('id').isInt(), validate], payPerDiem);
router.delete('/:id', authorize(...MONEY), [param('id').isInt(), validate], deletePerDiem);

export default router;