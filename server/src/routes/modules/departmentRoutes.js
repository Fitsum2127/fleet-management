import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  listDepartments, headCandidates, createDepartment, updateDepartment, deleteDepartment,
} from '../../controllers/departmentController.js';

export const basePath = '/departments';

const router = Router();

const rules = [
  body('code').trim().notEmpty().withMessage('validation.required').isLength({ max: 20 }).withMessage('validation.invalid'),
  body('name').trim().notEmpty().withMessage('validation.required').isLength({ max: 150 }).withMessage('validation.invalid'),
  body('name_am').optional({ values: 'falsy' }).trim().isLength({ max: 150 }).withMessage('validation.invalid'),
  body('head_user_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
];

router.use(authenticate);

router.get('/', authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.FINANCE), listDepartments);
router.get('/head-candidates', authorize(ROLES.ADMIN), headCandidates);
router.post('/', authorize(ROLES.ADMIN), [...rules, validate], createDepartment);
router.put('/:id', authorize(ROLES.ADMIN), [param('id').isInt(), ...rules, validate], updateDepartment);
router.delete('/:id', authorize(ROLES.ADMIN), [param('id').isInt(), validate], deleteDepartment);

export default router;