import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { listExpenses, expenseSummary, createExpense, deleteExpense } from '../../controllers/budgetController.js';

export const basePath = '/expenses';

const router = Router();
const DATE = { format: 'YYYY-MM-DD', strictMode: true };
const VIEW = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.FINANCE, ROLES.DEPT_HEAD];
const MANAGE = [ROLES.ADMIN, ROLES.FINANCE];

router.use(authenticate);

router.get('/summary', authorize(...VIEW), expenseSummary);
router.get('/', authorize(...VIEW), listExpenses);

router.post(
  '/',
  authorize(...MANAGE),
  [
    body('category').isIn(['fuel', 'maintenance', 'trip', 'insurance', 'per_diem', 'parts', 'other']).withMessage('validation.invalid'),
    body('amount').isFloat({ min: 0.01 }).withMessage('validation.invalid'),
    body('department_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
    body('vehicle_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
    body('description').optional({ values: 'falsy' }).trim().isLength({ max: 255 }).withMessage('validation.invalid'),
    body('expense_date').optional({ values: 'falsy' }).isDate(DATE).withMessage('validation.invalid'),
    validate,
  ],
  createExpense
);

router.delete('/:id', authorize(...MANAGE), [param('id').isInt(), validate], deleteExpense);

export default router;