import { Router } from 'express';
import { body, param } from 'express-validator';
import rateLimit from 'express-rate-limit';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  publicTargets, submitFeedback, listFeedback, feedbackStats, myFeedback, respondFeedback, deleteFeedback,
} from '../../controllers/feedbackController.js';

export const basePath = '/feedback';

const router = Router();
const MANAGE = [ROLES.ADMIN, ROLES.FLEET_MANAGER];

const publicLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'errors.tooManyAttempts' },
});

router.get('/targets', publicTargets);
router.post(
  '/public',
  publicLimiter,
  [
    body('vehicle_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
    body('shuttle_route_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('validation.invalid'),
    body('category').optional({ values: 'falsy' }).isIn(['driving', 'cleanliness', 'delay', 'safety', 'other']).withMessage('validation.invalid'),
    body('comment').optional({ values: 'falsy' }).trim().isLength({ max: 1000 }).withMessage('validation.invalid'),
    body('contact').optional({ values: 'falsy' }).trim().isLength({ max: 150 }).withMessage('validation.invalid'),
    validate,
  ],
  submitFeedback
);

router.use(authenticate);

router.get('/stats', authorize(...MANAGE), feedbackStats);
router.get('/mine', authorize(ROLES.DRIVER), myFeedback);
router.get('/', authorize(...MANAGE), listFeedback);

router.patch(
  '/:id/respond',
  authorize(...MANAGE),
  [
    param('id').isInt(),
    body('status').isIn(['new', 'reviewed', 'closed']).withMessage('validation.invalid'),
    body('response').optional({ values: 'falsy' }).trim().isLength({ max: 1000 }).withMessage('validation.invalid'),
    validate,
  ],
  respondFeedback
);

router.delete('/:id', authorize(...MANAGE), [param('id').isInt(), validate], deleteFeedback);

export default router;