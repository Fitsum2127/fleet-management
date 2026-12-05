import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { upload } from '../../middleware/upload.js';
import {
  getChecklist, createInspection, listInspections, getInspection, deleteInspection,
} from '../../controllers/inspectionController.js';

export const basePath = '/inspections';

const router = Router();
const VIEW = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.MECHANIC, ROLES.DRIVER];

router.use(authenticate);

router.get('/checklist', authorize(...VIEW), getChecklist);
router.get('/', authorize(...VIEW), listInspections);
router.get('/:id', authorize(...VIEW), [param('id').isInt(), validate], getInspection);

router.post(
  '/',
  authorize(ROLES.DRIVER),
  upload('inspections').any(),
  [
    body('inspection_type').isIn(['pre_trip', 'post_trip']).withMessage('validation.invalid'),
    body('trip_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
    body('vehicle_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
    body('odometer').optional({ values: 'falsy' }).isInt({ min: 0 }).withMessage('validation.invalid'),
    body('notes').optional({ values: 'falsy' }).trim().isLength({ max: 500 }).withMessage('validation.invalid'),
    body('items').notEmpty().withMessage('validation.required'),
  ],
  validate,
  createInspection
);

router.delete('/:id', authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER), [param('id').isInt(), validate], deleteInspection);

export default router;