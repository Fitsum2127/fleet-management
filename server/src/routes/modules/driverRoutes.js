import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { upload } from '../../middleware/upload.js';
import {
  listDrivers, getDriver, getMyDriver, createDriver, updateDriver, deleteDriver,
} from '../../controllers/driverController.js';

export const basePath = '/drivers';

const router = Router();

const VIEW = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.FINANCE];
const MANAGE = [ROLES.ADMIN, ROLES.FLEET_MANAGER];

const rules = [
  body('full_name').trim().notEmpty().withMessage('validation.required'),
  body('email').trim().isEmail().withMessage('validation.email'),
  body('phone').optional({ values: 'falsy' }).trim().isLength({ max: 30 }).withMessage('validation.invalid'),
  body('license_number').trim().notEmpty().withMessage('validation.required'),
  body('license_grade').optional({ values: 'falsy' }).trim().isLength({ max: 20 }).withMessage('validation.invalid'),
  body('license_expiry').isISO8601().withMessage('validation.required'),
  body('employee_id').optional({ values: 'falsy' }).trim().isLength({ max: 40 }).withMessage('validation.invalid'),
  body('hire_date').optional({ values: 'falsy' }).isISO8601().withMessage('validation.invalid'),
  body('address').optional({ values: 'falsy' }).trim().isLength({ max: 255 }).withMessage('validation.invalid'),
  body('assigned_vehicle_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
  body('department_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
];

router.use(authenticate);

router.get('/me', authorize(ROLES.DRIVER), getMyDriver);
router.get('/', authorize(...VIEW), listDrivers);
router.get('/:id', authorize(...VIEW), [param('id').isInt(), validate], getDriver);

router.post(
  '/',
  authorize(...MANAGE),
  upload('drivers').single('photo'),
  [...rules, body('password').optional({ values: 'falsy' }).isLength({ min: 8 }).withMessage('validation.passwordMin')],
  validate,
  createDriver
);
router.put(
  '/:id',
  authorize(...MANAGE),
  upload('drivers').single('photo'),
  [
    param('id').isInt(),
    ...rules,
    body('status').optional({ values: 'falsy' }).isIn(['active', 'suspended', 'inactive']).withMessage('validation.invalid'),
  ],
  validate,
  updateDriver
);
router.delete('/:id', authorize(...MANAGE), [param('id').isInt(), validate], deleteDriver);

export default router;