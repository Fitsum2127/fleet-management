import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  listClaims, claimStats, getClaim, createClaim, updateClaim, changeStatus, deleteClaim,
} from '../../controllers/claimController.js';

export const basePath = '/claims';

const router = Router();
const VIEW = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.FINANCE];

router.use(authenticate);

router.get('/stats', authorize(...VIEW), claimStats);
router.get('/', authorize(...VIEW), listClaims);
router.get('/:id', authorize(...VIEW), [param('id').isInt(), validate], getClaim);

router.post(
  '/',
  authorize(...VIEW),
  [
    body('incident_id').isInt({ min: 1 }).withMessage('validation.required'),
    body('claim_amount').isFloat({ min: 0.01 }).withMessage('validation.invalid'),
    body('notes').optional({ values: 'falsy' }).trim().isLength({ max: 500 }).withMessage('validation.invalid'),
    validate,
  ],
  createClaim
);

router.put(
  '/:id',
  authorize(...VIEW),
  [
    param('id').isInt(),
    body('claim_amount').optional({ values: 'falsy' }).isFloat({ min: 0.01 }).withMessage('validation.invalid'),
    body('notes').optional({ values: 'falsy' }).trim().isLength({ max: 500 }).withMessage('validation.invalid'),
    validate,
  ],
  updateClaim
);

router.patch(
  '/:id/status',
  authorize(...VIEW),
  [
    param('id').isInt(),
    body('status').isIn(['under_review', 'approved', 'settled', 'rejected']).withMessage('validation.invalid'),
    body('note').optional({ values: 'falsy' }).trim().isLength({ max: 500 }).withMessage('validation.invalid'),
    body('settled_amount').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('validation.invalid'),
    validate,
  ],
  changeStatus
);

router.delete('/:id', authorize(...VIEW), [param('id').isInt(), validate], deleteClaim);

export default router;