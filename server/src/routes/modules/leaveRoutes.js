import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { listLeaves, createLeave, decideLeave, deleteLeave } from '../../controllers/leaveController.js';

export const basePath = '/leaves';

const router = Router();
const DATE = { format: 'YYYY-MM-DD', strictMode: true };

router.use(authenticate);

router.get('/', authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.DRIVER), listLeaves);

router.post(
  '/',
  authorize(ROLES.DRIVER),
  [
    body('leave_type').isIn(['annual', 'sick', 'maternity', 'other']).withMessage('validation.invalid'),
    body('start_date').isDate(DATE).withMessage('validation.required'),
    body('end_date').isDate(DATE).withMessage('validation.required'),
    body('reason').optional({ values: 'falsy' }).trim().isLength({ max: 500 }).withMessage('validation.invalid'),
    validate,
  ],
  createLeave
);

router.patch(
  '/:id/decision',
  authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER),
  [
    param('id').isInt(),
    body('decision').isIn(['approved', 'rejected']).withMessage('validation.invalid'),
    body('note').optional({ values: 'falsy' }).trim().isLength({ max: 500 }).withMessage('validation.invalid'),
    validate,
  ],
  decideLeave
);

router.delete('/:id', authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.DRIVER), [param('id').isInt(), validate], deleteLeave);

export default router;