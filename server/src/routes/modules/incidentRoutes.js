import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { upload } from '../../middleware/upload.js';
import {
  listIncidents, incidentStats, getIncident, createIncident, updateIncident, removePhoto, deleteIncident,
} from '../../controllers/incidentController.js';

export const basePath = '/incidents';

const router = Router();
const VIEW = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.FINANCE, ROLES.DRIVER];
const MANAGE = [ROLES.ADMIN, ROLES.FLEET_MANAGER];

const rules = [
  body('incident_date').isISO8601().withMessage('validation.required'),
  body('location').trim().notEmpty().withMessage('validation.required').isLength({ max: 200 }).withMessage('validation.invalid'),
  body('police_report_no').optional({ values: 'falsy' }).trim().isLength({ max: 60 }).withMessage('validation.invalid'),
  body('description').trim().notEmpty().withMessage('validation.required').isLength({ max: 5000 }).withMessage('validation.invalid'),
  body('severity').isIn(['minor', 'moderate', 'severe']).withMessage('validation.invalid'),
  body('driver_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
];

router.use(authenticate);

router.get('/stats', authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.FINANCE), incidentStats);
router.get('/', authorize(...VIEW), listIncidents);
router.get('/:id', authorize(...VIEW), [param('id').isInt(), validate], getIncident);

router.post(
  '/',
  authorize(ROLES.DRIVER, ...MANAGE),
  upload('incidents').array('photos', 5),
  [body('vehicle_id').isInt({ min: 1 }).withMessage('validation.required'), ...rules],
  validate,
  createIncident
);

router.put('/:id', authorize(...MANAGE), upload('incidents').array('photos', 5), [param('id').isInt(), ...rules], validate, updateIncident);
router.post('/:id/photos/remove', authorize(...MANAGE), [param('id').isInt(), body('path').isString().notEmpty().withMessage('validation.required'), validate], removePhoto);
router.delete('/:id', authorize(...MANAGE), [param('id').isInt(), validate], deleteIncident);

export default router;