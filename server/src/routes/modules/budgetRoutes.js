import { Router } from 'express';
import { body, param, query } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  listBudgets, budgetSummary, saveBudget, deleteBudget, costPerKm,
} from '../../controllers/budgetController.js';

export const basePath = '/budgets';

const router = Router();
const DATE = { format: 'YYYY-MM-DD', strictMode: true };
const REPORT = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.FINANCE];

router.use(authenticate);

router.get(
  '/cost-per-km',
  authorize(...REPORT),
  [query('from').optional({ values: 'falsy' }).isDate(DATE).withMessage('validation.invalid'), query('to').optional({ values: 'falsy' }).isDate(DATE).withMessage('validation.invalid'), validate],
  costPerKm
);

router.get('/', authorize(...REPORT, ROLES.DEPT_HEAD), listBudgets);
router.get('/:departmentId/summary', authorize(...REPORT, ROLES.DEPT_HEAD), [param('departmentId').isInt(), validate], budgetSummary);

router.post(
  '/',
  authorize(ROLES.ADMIN, ROLES.FINANCE),
  [
    body('department_id').isInt({ min: 1 }).withMessage('validation.required'),
    body('fiscal_year').isInt({ min: 2000, max: 2100 }).withMessage('validation.invalid'),
    body('amount').isFloat({ min: 0 }).withMessage('validation.invalid'),
    validate,
  ],
  saveBudget
);

router.delete('/:id', authorize(ROLES.ADMIN, ROLES.FINANCE), [param('id').isInt(), validate], deleteBudget);

export default router;