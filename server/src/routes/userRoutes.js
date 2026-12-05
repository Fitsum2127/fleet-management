import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  listUsers, createUser, updateUser, setUserStatus, resetPassword,
} from '../controllers/userController.js';

const router = Router();
router.use(authenticate, authorize(ROLES.ADMIN));

const userRules = [
  body('full_name').trim().notEmpty().withMessage('validation.required'),
  body('email').trim().isEmail().withMessage('validation.email'),
  body('phone').optional({ values: 'falsy' }).trim().isLength({ max: 30 }).withMessage('validation.invalid'),
  body('role_id').isInt({ min: 1 }).withMessage('validation.required'),
  body('department_id').optional({ values: 'null' }).isInt().withMessage('validation.invalid'),
];

router.get('/', listUsers);

router.post(
  '/',
  [
    ...userRules,
    body('password').optional({ values: 'falsy' }).isLength({ min: 8 }).withMessage('validation.passwordMin'),
    validate,
  ],
  createUser
);

router.put('/:id', [param('id').isInt(), ...userRules, validate], updateUser);

router.patch(
  '/:id/status',
  [param('id').isInt(), body('is_active').isBoolean().withMessage('validation.invalid'), validate],
  setUserStatus
);

router.post('/:id/reset-password', [param('id').isInt(), validate], resetPassword);

export default router;