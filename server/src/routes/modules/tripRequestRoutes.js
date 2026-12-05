import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  listRequests, requestStats, getRequest, createRequest, updateRequest, deptDecision, fleetReject,
  getAvailability, assignRequest, unassignRequest, cancelRequest, poolSuggestions, acceptPool,
} from '../../controllers/tripRequestController.js';

export const basePath = '/trip-requests';

const router = Router();
const DATE = { format: 'YYYY-MM-DD', strictMode: true };

const STAFF = [ROLES.ADMIN, ROLES.FLEET_MANAGER];
const VIEW = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.DEPT_HEAD, ROLES.DRIVER];

const rules = [
  body('origin').optional({ values: 'falsy' }).trim().isLength({ max: 150 }).withMessage('validation.invalid'),
  body('destination').trim().notEmpty().withMessage('validation.required').isLength({ max: 150 }).withMessage('validation.invalid'),
  body('purpose').trim().notEmpty().withMessage('validation.required').isLength({ max: 500 }).withMessage('validation.invalid'),
  body('trip_date').isDate(DATE).withMessage('validation.required'),
  body('return_date').isDate(DATE).withMessage('validation.required'),
  body('departure_time').isTime({ hourFormat: 'hour24' }).withMessage('validation.required'),
  body('return_time').optional({ values: 'falsy' }).isTime({ hourFormat: 'hour24' }).withMessage('validation.invalid'),
  body('passenger_count').isInt({ min: 1, max: 100 }).withMessage('validation.invalid'),
  body('passenger_names').optional({ values: 'falsy' }).isLength({ max: 2000 }).withMessage('validation.invalid'),
  body('trip_type').isIn(['city', 'field']).withMessage('validation.invalid'),
  body('estimated_km').optional({ values: 'falsy' }).isInt({ min: 1 }).withMessage('validation.invalid'),
];

router.use(authenticate);

router.get('/stats', authorize(...VIEW), requestStats);
router.get('/pooling/suggestions', authorize(...STAFF), poolSuggestions);
router.post(
  '/pooling/accept',
  authorize(...STAFF),
  [body('request_ids').isArray({ min: 2, max: 2 }).withMessage('validation.invalid'), validate],
  acceptPool
);

router.get('/', authorize(...VIEW), listRequests);
router.post(
  '/',
  authorize(ROLES.DEPT_HEAD),
  [...rules, body('priority').optional({ values: 'falsy' }).isIn(['normal', 'high', 'emergency']).withMessage('validation.invalid'), validate],
  createRequest
);

router.get('/:id', authorize(...VIEW), [param('id').isInt(), validate], getRequest);
router.put('/:id', authorize(ROLES.DEPT_HEAD, ROLES.ADMIN), [param('id').isInt(), ...rules, validate], updateRequest);

router.get('/:id/availability', authorize(...STAFF), [param('id').isInt(), validate], getAvailability);

router.post(
  '/:id/dept-decision',
  authorize(ROLES.DEPT_HEAD),
  [
    param('id').isInt(),
    body('decision').isIn(['approve', 'reject']).withMessage('validation.invalid'),
    body('comment').optional({ values: 'falsy' }).trim().isLength({ max: 500 }).withMessage('validation.invalid'),
    validate,
  ],
  deptDecision
);

router.post(
  '/:id/reject',
  authorize(...STAFF),
  [
    param('id').isInt(),
    body('comment').trim().notEmpty().withMessage('validation.required').isLength({ max: 500 }).withMessage('validation.invalid'),
    validate,
  ],
  fleetReject
);

router.post(
  '/:id/assign',
  authorize(...STAFF),
  [
    param('id').isInt(),
    body('vehicle_id').isInt({ min: 1 }).withMessage('validation.required'),
    body('driver_id').isInt({ min: 1 }).withMessage('validation.required'),
    body('comment').optional({ values: 'falsy' }).trim().isLength({ max: 500 }).withMessage('validation.invalid'),
    validate,
  ],
  assignRequest
);

router.post('/:id/unassign', authorize(...STAFF), [param('id').isInt(), validate], unassignRequest);

router.post(
  '/:id/cancel',
  authorize(ROLES.DEPT_HEAD, ...STAFF),
  [
    param('id').isInt(),
    body('comment').optional({ values: 'falsy' }).trim().isLength({ max: 500 }).withMessage('validation.invalid'),
    validate,
  ],
  cancelRequest
);

export default router;