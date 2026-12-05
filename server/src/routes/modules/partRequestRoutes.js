import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  listRequests, createRequest, decideRequest, issueRequest, deleteRequest,
} from '../../controllers/partRequestController.js';

export const basePath = '/parts-requests';

const router = Router();
const VIEW = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.MECHANIC, ROLES.STOREKEEPER];
const STORE = [ROLES.ADMIN, ROLES.STOREKEEPER];

router.use(authenticate);

router.get('/', authorize(...VIEW), listRequests);

router.post(
  '/',
  authorize(ROLES.MECHANIC),
  [
    body('part_id').isInt({ min: 1 }).withMessage('validation.required'),
    body('quantity').isInt({ min: 1 }).withMessage('validation.invalid'),
    body('work_order_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
    body('note').optional({ values: 'falsy' }).trim().isLength({ max: 255 }).withMessage('validation.invalid'),
    validate,
  ],
  createRequest
);

router.patch(
  '/:id/decision',
  authorize(...STORE),
  [
    param('id').isInt(),
    body('decision').isIn(['approve', 'reject']).withMessage('validation.invalid'),
    body('note').optional({ values: 'falsy' }).trim().isLength({ max: 255 }).withMessage('validation.invalid'),
    validate,
  ],
  decideRequest
);

router.post('/:id/issue', authorize(...STORE), [param('id').isInt(), validate], issueRequest);
router.delete('/:id', authorize(ROLES.MECHANIC, ...STORE), [param('id').isInt(), validate], deleteRequest);

export default router;