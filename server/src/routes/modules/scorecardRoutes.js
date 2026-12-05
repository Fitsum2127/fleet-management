import { Router } from 'express';
import { param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { listScores, myScore, driverHistory, recalculate } from '../../controllers/scorecardController.js';

export const basePath = '/scorecard';

const router = Router();
const MANAGE = [ROLES.ADMIN, ROLES.FLEET_MANAGER];

router.use(authenticate);

router.get('/me', authorize(ROLES.DRIVER), myScore);
router.get('/', authorize(...MANAGE), listScores);
router.post('/recalculate', authorize(...MANAGE), recalculate);
router.get('/:driverId', authorize(...MANAGE), [param('driverId').isInt(), validate], driverHistory);

export default router;