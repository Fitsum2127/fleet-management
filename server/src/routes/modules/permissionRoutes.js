import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { MODULES } from '../../services/permissionService.js';
import { getMatrix, saveRole, resetRole } from '../../controllers/permissionController.js';

export const basePath = '/permissions';

const router = Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/', getMatrix);

router.put(
  '/:roleId',
  [
    param('roleId').isInt(),
    body('permissions').isArray({ min: 1, max: 100 }).withMessage('validation.invalid'),
    body('permissions.*.module').isIn(MODULES).withMessage('validation.invalid'),
    body('permissions.*.can_view').isBoolean().withMessage('validation.invalid'),
    body('permissions.*.can_create').isBoolean().withMessage('validation.invalid'),
    body('permissions.*.can_edit').isBoolean().withMessage('validation.invalid'),
    body('permissions.*.can_delete').isBoolean().withMessage('validation.invalid'),
    validate,
  ],
  saveRole
);

router.post('/:roleId/reset', [param('roleId').isInt(), validate], resetRole);

export default router;