import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  listVouchers, voucherStats, getVoucher, createVoucher, decideVoucher, deleteVoucher,
} from '../../controllers/voucherController.js';

export const basePath = '/vouchers';

const router = Router();
const DATE = { format: 'YYYY-MM-DD', strictMode: true };

const VIEW = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.FINANCE, ROLES.DRIVER];
const ISSUE = [ROLES.ADMIN, ROLES.FLEET_MANAGER];

router.use(authenticate);

router.get('/stats', authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.FINANCE), voucherStats);
router.get('/', authorize(...VIEW), listVouchers);
router.get('/:id', authorize(...VIEW), [param('id').isInt(), validate], getVoucher);

router.post(
  '/',
  authorize(...ISSUE),
  [
    body('vehicle_id').isInt({ min: 1 }).withMessage('validation.required'),
    body('liters').isFloat({ min: 1, max: 1000 }).withMessage('validation.invalid'),
    body('department_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
    body('expiry_date').optional({ values: 'falsy' }).isDate(DATE).withMessage('validation.invalid'),
    validate,
  ],
  createVoucher
);

router.patch(
  '/:id/decision',
  authorize(ROLES.ADMIN, ROLES.FINANCE),
  [param('id').isInt(), body('decision').isIn(['approve', 'reject']).withMessage('validation.invalid'), validate],
  decideVoucher
);

router.delete('/:id', authorize(...ISSUE), [param('id').isInt(), validate], deleteVoucher);

export default router;