import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { upload } from '../../middleware/upload.js';
import {
  listDocuments, getDocument, createDocument, updateDocument, deleteDocument,
} from '../../controllers/documentController.js';

export const basePath = '/documents';

const router = Router();

const VIEW = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.FINANCE, ROLES.MECHANIC];
const MANAGE = [ROLES.ADMIN, ROLES.FLEET_MANAGER];

const rules = [
  body('doc_type').isIn(['libre', 'insurance', 'bolo', 'road_permit', 'other']).withMessage('validation.invalid'),
  body('doc_number').optional({ values: 'falsy' }).trim().isLength({ max: 80 }).withMessage('validation.invalid'),
  body('issue_date').optional({ values: 'falsy' }).isISO8601().withMessage('validation.invalid'),
  body('expiry_date').optional({ values: 'falsy' }).isISO8601().withMessage('validation.invalid'),
];

router.use(authenticate);

router.get('/', authorize(...VIEW), listDocuments);
router.get('/:id', authorize(...VIEW), [param('id').isInt(), validate], getDocument);

router.post(
  '/',
  authorize(...MANAGE),
  upload('documents', { maxMb: 10 }).single('file'),
  [body('vehicle_id').isInt({ min: 1 }).withMessage('validation.required'), ...rules],
  validate,
  createDocument
);
router.put(
  '/:id',
  authorize(...MANAGE),
  upload('documents', { maxMb: 10 }).single('file'),
  [param('id').isInt(), ...rules],
  validate,
  updateDocument
);
router.delete('/:id', authorize(...MANAGE), [param('id').isInt(), validate], deleteDocument);

export default router;