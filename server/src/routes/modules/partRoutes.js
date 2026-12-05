import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  listParts, partStats, listCategories, getPart, createPart, updatePart, deletePart,
  stockIn, stockOut, listMovements,
} from '../../controllers/partController.js';

export const basePath = '/parts';

const router = Router();

const VIEW = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.MECHANIC, ROLES.STOREKEEPER, ROLES.FINANCE];
const EDIT = [ROLES.ADMIN, ROLES.MECHANIC, ROLES.STOREKEEPER];
const STORE = [ROLES.ADMIN, ROLES.STOREKEEPER];

const partRules = [
  body('part_no').trim().notEmpty().withMessage('validation.required').isLength({ max: 50 }).withMessage('validation.invalid'),
  body('name').trim().notEmpty().withMessage('validation.required').isLength({ max: 150 }).withMessage('validation.invalid'),
  body('category').optional({ values: 'falsy' }).trim().isLength({ max: 80 }).withMessage('validation.invalid'),
  body('unit').optional({ values: 'falsy' }).trim().isLength({ max: 20 }).withMessage('validation.invalid'),
  body('min_level').optional({ values: 'falsy' }).isInt({ min: 0 }).withMessage('validation.invalid'),
  body('unit_cost').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('validation.invalid'),
  body('location').optional({ values: 'falsy' }).trim().isLength({ max: 80 }).withMessage('validation.invalid'),
];

router.use(authenticate);

router.get('/stats', authorize(...VIEW), partStats);
router.get('/categories', authorize(...VIEW), listCategories);
router.get('/movements', authorize(...VIEW), listMovements);

router.get('/', authorize(...VIEW), listParts);
router.post(
  '/',
  authorize(...EDIT),
  [...partRules, body('quantity').optional({ values: 'falsy' }).isInt({ min: 0 }).withMessage('validation.invalid'), validate],
  createPart
);

router.get('/:id', authorize(...VIEW), [param('id').isInt(), validate], getPart);
router.put('/:id', authorize(...EDIT), [param('id').isInt(), ...partRules, validate], updatePart);
router.delete('/:id', authorize(...STORE), [param('id').isInt(), validate], deletePart);

router.post(
  '/:id/stock-in',
  authorize(...STORE),
  [
    param('id').isInt(),
    body('quantity').isInt({ min: 1 }).withMessage('validation.invalid'),
    body('unit_cost').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('validation.invalid'),
    body('note').optional({ values: 'falsy' }).trim().isLength({ max: 255 }).withMessage('validation.invalid'),
    validate,
  ],
  stockIn
);

router.post(
  '/:id/stock-out',
  authorize(...STORE),
  [
    param('id').isInt(),
    body('quantity').isInt({ min: 1 }).withMessage('validation.invalid'),
    body('work_order_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
    body('note').optional({ values: 'falsy' }).trim().isLength({ max: 255 }).withMessage('validation.invalid'),
    validate,
  ],
  stockOut
);

export default router;