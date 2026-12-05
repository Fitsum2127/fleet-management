import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { listQuotas, saveQuota, deleteQuota } from '../../controllers/voucherController.js';

export const basePath = '/fuel-quotas';

const router = Router();
const MANAGE = [ROLES.ADMIN, ROLES.FLEET_MANAGER];

router.use(authenticate);

router.get('/', authorize(...MANAGE, ROLES.FINANCE, ROLES.DEPT_HEAD), listQuotas);

router.post(
  '/',
  authorize(...MANAGE),
  [
    body('department_id').isInt({ min: 1 }).withMessage('validation.required'),
    body('month').matches(/^\d{4}-(0[1-9]|1[0-2])$/).withMessage('validation.invalid'),
    body('quota_liters').isFloat({ min: 0 }).withMessage('validation.invalid'),
    validate,
  ],
  saveQuota
);

router.delete('/:id', authorize(...MANAGE), [param('id').isInt(), validate], deleteQuota);

export default router;