import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { upload } from '../../middleware/upload.js';
import {
  listVehicles, getVehicle, vehicleStats, createVehicle, updateVehicle, setVehicleStatus, deleteVehicle,
} from '../../controllers/vehicleController.js';

export const basePath = '/vehicles';

const router = Router();

const VIEW = [
  ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.MECHANIC, ROLES.FINANCE,
  ROLES.DRIVER, ROLES.GATEKEEPER, ROLES.STOREKEEPER,
];
const MANAGE = [ROLES.ADMIN, ROLES.FLEET_MANAGER];

const rules = [
  body('plate_number').trim().notEmpty().withMessage('validation.required').isLength({ max: 30 }).withMessage('validation.invalid'),
  body('make').trim().notEmpty().withMessage('validation.required'),
  body('model').trim().notEmpty().withMessage('validation.required'),
  body('year').optional({ values: 'falsy' }).isInt({ min: 1980, max: 2100 }).withMessage('validation.invalid'),
  body('seats').optional({ values: 'falsy' }).isInt({ min: 1, max: 100 }).withMessage('validation.invalid'),
  body('vehicle_type').optional({ values: 'falsy' }).isIn(['sedan', 'suv', 'pickup', 'minibus', 'bus', 'ambulance', 'truck']).withMessage('validation.invalid'),
  body('fuel_type').optional({ values: 'falsy' }).isIn(['petrol', 'diesel']).withMessage('validation.invalid'),
  body('tank_capacity').optional({ values: 'falsy' }).isFloat({ min: 1 }).withMessage('validation.invalid'),
  body('purchase_date').optional({ values: 'falsy' }).isISO8601().withMessage('validation.invalid'),
  body('purchase_price').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('validation.invalid'),
  body('salvage_value').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('validation.invalid'),
  body('useful_life_years').optional({ values: 'falsy' }).isInt({ min: 1, max: 50 }).withMessage('validation.invalid'),
  body('current_odometer').optional({ values: 'falsy' }).isInt({ min: 0 }).withMessage('validation.invalid'),
  body('department_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
];

router.use(authenticate);

router.get('/stats', authorize(...VIEW), vehicleStats);
router.get('/', authorize(...VIEW), listVehicles);
router.get('/:id', authorize(...VIEW), [param('id').isInt(), validate], getVehicle);

router.post('/', authorize(...MANAGE), upload('vehicles').single('photo'), rules, validate, createVehicle);
router.put('/:id', authorize(...MANAGE), upload('vehicles').single('photo'), [param('id').isInt(), ...rules], validate, updateVehicle);
router.patch(
  '/:id/status',
  authorize(...MANAGE),
  [
    param('id').isInt(),
    body('status').isIn(['available', 'under_maintenance', 'out_of_service']).withMessage('validation.invalid'),
    validate,
  ],
  setVehicleStatus
);
router.delete('/:id', authorize(...MANAGE), [param('id').isInt(), validate], deleteVehicle);

export default router;