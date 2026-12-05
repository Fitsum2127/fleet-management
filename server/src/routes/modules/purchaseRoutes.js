import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  listPurchases, purchaseStats, createPurchase, decidePurchase, receivePurchase, deletePurchase,
} from '../../controllers/purchaseController.js';

export const basePath = '/purchase-requests';

const router = Router();
const VIEW = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.FINANCE, ROLES.STOREKEEPER, ROLES.MECHANIC];
const CREATE = [ROLES.ADMIN, ROLES.STOREKEEPER, ROLES.MECHANIC];

router.use(authenticate);

router.get('/stats', authorize(...VIEW), purchaseStats);
router.get('/', authorize(...VIEW), listPurchases);

router.post(
  '/',
  authorize(...CREATE),
  [
    body('part_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
    body('item_name').optional({ values: 'falsy' }).trim().isLength({ max: 150 }).withMessage('validation.invalid'),
    body('quantity').isInt({ min: 1 }).withMessage('validation.invalid'),
    body('estimated_cost').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('validation.invalid'),
    body('note').optional({ values: 'falsy' }).trim().isLength({ max: 255 }).withMessage('validation.invalid'),
    validate,
  ],
  createPurchase
);

router.patch(
  '/:id/decision',
  authorize(ROLES.ADMIN, ROLES.FINANCE),
  [
    param('id').isInt(),
    body('decision').isIn(['approve', 'reject']).withMessage('validation.invalid'),
    body('note').optional({ values: 'falsy' }).trim().isLength({ max: 255 }).withMessage('validation.invalid'),
    validate,
  ],
  decidePurchase
);

router.post(
  '/:id/receive',
  authorize(ROLES.ADMIN, ROLES.STOREKEEPER),
  [param('id').isInt(), body('actual_cost').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('validation.invalid'), validate],
  receivePurchase
);

router.delete('/:id', authorize(...CREATE), [param('id').isInt(), validate], deletePurchase);

export default router;