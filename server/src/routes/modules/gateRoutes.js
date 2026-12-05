import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  scanPass, todaySummary, listLogs, listPasses, passForTrip, revokePass,
} from '../../controllers/gateController.js';

export const basePath = '/gate';

const router = Router();
const GATE = [ROLES.ADMIN, ROLES.GATEKEEPER];
const VIEW = [ROLES.ADMIN, ROLES.GATEKEEPER, ROLES.FLEET_MANAGER];

router.use(authenticate);

router.post(
  '/scan',
  authorize(...GATE),
  [
    body('token').isString().trim().notEmpty().withMessage('validation.required'),
    body('odometer').isInt({ min: 0 }).withMessage('validation.required'),
    validate,
  ],
  scanPass
);

router.get('/today', authorize(...VIEW), todaySummary);
router.get('/logs', authorize(...VIEW), listLogs);
router.get('/passes', authorize(...VIEW), listPasses);
router.get(
  '/passes/trip/:tripId',
  authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.DRIVER, ROLES.DEPT_HEAD),
  [param('tripId').isInt(), validate],
  passForTrip
);
router.post('/passes/:id/revoke', authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER), [param('id').isInt(), validate], revokePass);

export default router;