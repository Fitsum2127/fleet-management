import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { upload } from '../../middleware/upload.js';
import {
  listWorkOrders, myReports, getWorkOrder, createWorkOrder, createBreakdown, updateWorkOrder,
  setWorkOrderStatus, addPart, removePart, addQuote, approveQuote, deleteQuote, financeDecision,
  completeWorkOrder, deleteWorkOrder, listSchedules, createSchedule, updateSchedule, deleteSchedule,
  maintenanceStats,
} from '../../controllers/maintenanceController.js';

export const basePath = '/maintenance';

const router = Router();
const DATE = { format: 'YYYY-MM-DD', strictMode: true };

const VIEW = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.MECHANIC, ROLES.FINANCE];
const MECH = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.MECHANIC];

const orderRules = [
  body('title').trim().notEmpty().withMessage('validation.required').isLength({ max: 200 }).withMessage('validation.invalid'),
  body('description').optional({ values: 'falsy' }).isLength({ max: 5000 }).withMessage('validation.invalid'),
  body('priority').optional({ values: 'falsy' }).isIn(['low', 'normal', 'high', 'urgent']).withMessage('validation.invalid'),
  body('odometer').optional({ values: 'falsy' }).isInt({ min: 0 }).withMessage('validation.invalid'),
  body('mechanic_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
];

const scheduleRules = [
  body('vehicle_id').isInt({ min: 1 }).withMessage('validation.required'),
  body('service_name').trim().notEmpty().withMessage('validation.required').isLength({ max: 120 }).withMessage('validation.invalid'),
  body('interval_km').optional({ values: 'falsy' }).isInt({ min: 1 }).withMessage('validation.invalid'),
  body('interval_days').optional({ values: 'falsy' }).isInt({ min: 1 }).withMessage('validation.invalid'),
  body('last_service_km').optional({ values: 'falsy' }).isInt({ min: 0 }).withMessage('validation.invalid'),
  body('last_service_date').optional({ values: 'falsy' }).isDate(DATE).withMessage('validation.invalid'),
];

router.use(authenticate);

router.get('/stats', authorize(...VIEW), maintenanceStats);

router.get('/schedules', authorize(...VIEW), listSchedules);
router.post('/schedules', authorize(...MECH), [...scheduleRules, validate], createSchedule);
router.put('/schedules/:id', authorize(...MECH), [param('id').isInt(), ...scheduleRules, validate], updateSchedule);
router.delete('/schedules/:id', authorize(...MECH), [param('id').isInt(), validate], deleteSchedule);

router.get('/my-reports', authorize(ROLES.DRIVER), myReports);
router.post(
  '/breakdown',
  authorize(ROLES.DRIVER),
  upload('maintenance').single('photo'),
  [
    body('vehicle_id').isInt({ min: 1 }).withMessage('validation.required'),
    body('title').trim().notEmpty().withMessage('validation.required').isLength({ max: 200 }).withMessage('validation.invalid'),
    body('description').optional({ values: 'falsy' }).isLength({ max: 5000 }).withMessage('validation.invalid'),
    body('odometer').optional({ values: 'falsy' }).isInt({ min: 0 }).withMessage('validation.invalid'),
  ],
  validate,
  createBreakdown
);

router.post('/quotes/:quoteId/approve', authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER), [param('quoteId').isInt(), validate], approveQuote);
router.delete('/quotes/:quoteId', authorize(...MECH), [param('quoteId').isInt(), validate], deleteQuote);

router.get('/', authorize(...VIEW), listWorkOrders);
router.post(
  '/',
  authorize(...MECH),
  upload('maintenance').single('photo'),
  [
    body('vehicle_id').isInt({ min: 1 }).withMessage('validation.required'),
    body('order_type').isIn(['preventive', 'corrective', 'breakdown']).withMessage('validation.invalid'),
    body('schedule_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
    ...orderRules,
  ],
  validate,
  createWorkOrder
);

router.get('/:id', authorize(...VIEW), [param('id').isInt(), validate], getWorkOrder);
router.put(
  '/:id',
  authorize(...MECH),
  [
    param('id').isInt(),
    body('title').optional({ values: 'falsy' }).trim().isLength({ max: 200 }).withMessage('validation.invalid'),
    body('description').optional({ values: 'falsy' }).isLength({ max: 5000 }).withMessage('validation.invalid'),
    body('priority').optional({ values: 'falsy' }).isIn(['low', 'normal', 'high', 'urgent']).withMessage('validation.invalid'),
    body('odometer').optional({ values: 'falsy' }).isInt({ min: 0 }).withMessage('validation.invalid'),
    body('mechanic_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
    body('vendor_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
    body('labor_cost').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('validation.invalid'),
    body('external_cost').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('validation.invalid'),
    validate,
  ],
  updateWorkOrder
);
router.patch(
  '/:id/status',
  authorize(...MECH),
  [param('id').isInt(), body('status').isIn(['in_garage', 'waiting_parts', 'cancelled']).withMessage('validation.invalid'), validate],
  setWorkOrderStatus
);

router.post(
  '/:id/parts',
  authorize(...MECH),
  [
    param('id').isInt(),
    body('part_id').isInt({ min: 1 }).withMessage('validation.required'),
    body('quantity').isInt({ min: 1 }).withMessage('validation.invalid'),
    validate,
  ],
  addPart
);
router.delete('/:id/parts/:rowId', authorize(...MECH), [param('id').isInt(), param('rowId').isInt(), validate], removePart);

router.post(
  '/:id/quotes',
  authorize(...MECH),
  [
    param('id').isInt(),
    body('vendor_id').isInt({ min: 1 }).withMessage('validation.required'),
    body('amount').isFloat({ min: 0.01 }).withMessage('validation.invalid'),
    body('details').optional({ values: 'falsy' }).isLength({ max: 500 }).withMessage('validation.invalid'),
    body('warranty_start').optional({ values: 'falsy' }).isDate(DATE).withMessage('validation.invalid'),
    body('warranty_end').optional({ values: 'falsy' }).isDate(DATE).withMessage('validation.invalid'),
    validate,
  ],
  addQuote
);

router.patch(
  '/:id/finance',
  authorize(ROLES.ADMIN, ROLES.FINANCE),
  [
    param('id').isInt(),
    body('decision').isIn(['approved', 'rejected']).withMessage('validation.invalid'),
    body('note').optional({ values: 'falsy' }).trim().isLength({ max: 500 }).withMessage('validation.invalid'),
    validate,
  ],
  financeDecision
);

router.post(
  '/:id/complete',
  authorize(...MECH),
  [
    param('id').isInt(),
    body('labor_cost').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('validation.invalid'),
    body('odometer').optional({ values: 'falsy' }).isInt({ min: 0 }).withMessage('validation.invalid'),
    validate,
  ],
  completeWorkOrder
);

router.delete('/:id', authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER), [param('id').isInt(), validate], deleteWorkOrder);

export default router;