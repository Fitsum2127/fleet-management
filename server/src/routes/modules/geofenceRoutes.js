import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  listGeofences, createGeofence, updateGeofence, toggleGeofence, deleteGeofence,
} from '../../controllers/geofenceController.js';

export const basePath = '/geofences';

const router = Router();
const MANAGE = [ROLES.ADMIN, ROLES.FLEET_MANAGER];

const rules = [
  body('name').trim().notEmpty().withMessage('validation.required').isLength({ max: 120 }).withMessage('validation.invalid'),
  body('vehicle_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
  body('polygon').optional().isArray({ max: 200 }).withMessage('validation.invalid'),
  body('allowed_start').optional({ values: 'falsy' }).isTime({ hourFormat: 'hour24' }).withMessage('validation.invalid'),
  body('allowed_end').optional({ values: 'falsy' }).isTime({ hourFormat: 'hour24' }).withMessage('validation.invalid'),
];

router.use(authenticate);

router.get('/', authorize(...MANAGE), listGeofences);
router.post('/', authorize(...MANAGE), [...rules, validate], createGeofence);
router.put('/:id', authorize(...MANAGE), [param('id').isInt(), ...rules, validate], updateGeofence);
router.patch('/:id/active', authorize(...MANAGE), [param('id').isInt(), body('is_active').isBoolean().withMessage('validation.invalid'), validate], toggleGeofence);
router.delete('/:id', authorize(...MANAGE), [param('id').isInt(), validate], deleteGeofence);

export default router;