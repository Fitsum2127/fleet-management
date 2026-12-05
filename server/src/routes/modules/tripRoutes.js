import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { listTrips, myTrips, getTrip, startMyTrip, completeMyTrip } from '../../controllers/tripController.js';

export const basePath = '/trips';

const router = Router();
router.use(authenticate);

router.get('/my', authorize(ROLES.DRIVER), myTrips);
router.get('/', authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER), listTrips);
router.get('/:id', authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.DRIVER), [param('id').isInt(), validate], getTrip);

router.post(
  '/:id/start',
  authorize(ROLES.DRIVER),
  [param('id').isInt(), body('odometer').optional({ values: 'falsy' }).isInt({ min: 0 }).withMessage('validation.invalid'), validate],
  startMyTrip
);

router.post(
  '/:id/complete',
  authorize(ROLES.DRIVER),
  [
    param('id').isInt(),
    body('end_odometer').isInt({ min: 0 }).withMessage('validation.required'),
    body('passengers').optional({ values: 'falsy' }).isInt({ min: 0, max: 200 }).withMessage('validation.invalid'),
    body('notes').optional({ values: 'falsy' }).trim().isLength({ max: 500 }).withMessage('validation.invalid'),
    validate,
  ],
  completeMyTrip
);

export default router;