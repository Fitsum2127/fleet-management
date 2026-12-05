import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  listVendors, getVendor, listWarranties, createVendor, updateVendor, deleteVendor,
} from '../../controllers/vendorController.js';

export const basePath = '/vendors';

const router = Router();
const VIEW = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.MECHANIC, ROLES.FINANCE];
const MANAGE = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.MECHANIC];

const rules = [
  body('name').trim().notEmpty().withMessage('validation.required').isLength({ max: 150 }).withMessage('validation.invalid'),
  body('contact_person').optional({ values: 'falsy' }).trim().isLength({ max: 120 }).withMessage('validation.invalid'),
  body('phone').optional({ values: 'falsy' }).trim().isLength({ max: 30 }).withMessage('validation.invalid'),
  body('email').optional({ values: 'falsy' }).trim().isEmail().withMessage('validation.email'),
  body('address').optional({ values: 'falsy' }).trim().isLength({ max: 255 }).withMessage('validation.invalid'),
  body('specialization').optional({ values: 'falsy' }).trim().isLength({ max: 150 }).withMessage('validation.invalid'),
];

router.use(authenticate);

router.get('/warranties', authorize(...VIEW), listWarranties);
router.get('/', authorize(...VIEW), listVendors);
router.get('/:id', authorize(...VIEW), [param('id').isInt(), validate], getVendor);

router.post('/', authorize(...MANAGE), [...rules, validate], createVendor);
router.put('/:id', authorize(...MANAGE), [param('id').isInt(), ...rules, validate], updateVendor);
router.delete('/:id', authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER), [param('id').isInt(), validate], deleteVendor);

export default router;