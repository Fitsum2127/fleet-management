import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  publicTimetable, listRoutes, createRoute, updateRoute, deleteRoute,
  listSchedules, createSchedule, updateSchedule, deleteSchedule,
} from '../../controllers/shuttleController.js';

export const basePath = '/shuttle';

const router = Router();
const MANAGE = [ROLES.ADMIN, ROLES.FLEET_MANAGER];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const routeRules = [
  body('name').trim().notEmpty().withMessage('validation.required').isLength({ max: 120 }).withMessage('validation.invalid'),
  body('origin').trim().notEmpty().withMessage('validation.required').isLength({ max: 120 }).withMessage('validation.invalid'),
  body('destination').trim().notEmpty().withMessage('validation.required').isLength({ max: 120 }).withMessage('validation.invalid'),
  body('stops').optional({ values: 'falsy' }),
];

const scheduleRules = [
  body('route_id').isInt({ min: 1 }).withMessage('validation.required'),
  body('departure_time').isTime({ hourFormat: 'hour24' }).withMessage('validation.required'),
  body('days_of_week')
    .custom((v) => {
      const list = (Array.isArray(v) ? v : String(v || '').split(',')).map((d) => String(d).trim()).filter(Boolean);
      return list.length > 0 && list.every((d) => DAYS.includes(d));
    })
    .withMessage('validation.invalid'),
  body('vehicle_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
  body('driver_id').optional({ values: 'falsy' }).isInt().withMessage('validation.invalid'),
];

router.get('/timetable', publicTimetable);

router.use(authenticate);

router.get('/routes', listRoutes);
router.post('/routes', authorize(...MANAGE), [...routeRules, validate], createRoute);
router.put('/routes/:id', authorize(...MANAGE), [param('id').isInt(), ...routeRules, validate], updateRoute);
router.delete('/routes/:id', authorize(...MANAGE), [param('id').isInt(), validate], deleteRoute);

router.get('/schedules', listSchedules);
router.post('/schedules', authorize(...MANAGE), [...scheduleRules, validate], createSchedule);
router.put('/schedules/:id', authorize(...MANAGE), [param('id').isInt(), ...scheduleRules, validate], updateSchedule);
router.delete('/schedules/:id', authorize(...MANAGE), [param('id').isInt(), validate], deleteSchedule);

export default router;