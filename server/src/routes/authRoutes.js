import { Router } from 'express';
import { body } from 'express-validator';
import rateLimit from 'express-rate-limit';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { login, me, updateProfile, changePassword } from '../controllers/authController.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'errors.tooManyAttempts' },
});

router.post(
  '/login',
  loginLimiter,
  [
    body('email').trim().isEmail().withMessage('validation.email'),
    body('password').notEmpty().withMessage('validation.required'),
    validate,
  ],
  login
);

router.get('/me', authenticate, me);

router.put(
  '/profile',
  authenticate,
  [
    body('full_name').trim().notEmpty().withMessage('validation.required'),
    body('phone').optional({ values: 'falsy' }).trim().isLength({ max: 30 }).withMessage('validation.invalid'),
    validate,
  ],
  updateProfile
);

router.put(
  '/change-password',
  authenticate,
  [
    body('currentPassword').notEmpty().withMessage('validation.required'),
    body('newPassword').isLength({ min: 8 }).withMessage('validation.passwordMin'),
    validate,
  ],
  changePassword
);

export default router;