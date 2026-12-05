import { Router } from 'express';
import { body, param } from 'express-validator';
import rateLimit from 'express-rate-limit';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { submitMessage, listMessages, setStatus, deleteMessage } from '../../controllers/contactController.js';

export const basePath = '/contact';

const router = Router();
const MANAGE = [ROLES.ADMIN, ROLES.FLEET_MANAGER];

const limiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'errors.tooManyAttempts' },
});

router.post(
  '/public',
  limiter,
  [
    body('name').trim().notEmpty().withMessage('validation.required').isLength({ max: 120 }).withMessage('validation.invalid'),
    body('email').trim().isEmail().withMessage('validation.email'),
    body('subject').trim().notEmpty().withMessage('validation.required').isLength({ max: 200 }).withMessage('validation.invalid'),
    body('message').trim().notEmpty().withMessage('validation.required').isLength({ max: 5000 }).withMessage('validation.invalid'),
    validate,
  ],
  submitMessage
);

router.use(authenticate);

router.get('/', authorize(...MANAGE), listMessages);
router.patch('/:id/status', authorize(...MANAGE), [param('id').isInt(), body('status').isIn(['new', 'read']).withMessage('validation.invalid'), validate], setStatus);
router.delete('/:id', authorize(...MANAGE), [param('id').isInt(), validate], deleteMessage);

export default router;