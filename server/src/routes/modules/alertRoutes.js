import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { listAlerts, alertStats, resolveAlert, resolveMany, deleteAlert, runChecks } from '../../controllers/alertController.js';

export const basePath = '/alerts';

const router = Router();
const MANAGE = [ROLES.ADMIN, ROLES.FLEET_MANAGER];

router.use(authenticate);

router.get('/stats', authorize(...MANAGE), alertStats);
router.get('/', authorize(...MANAGE), listAlerts);
router.post('/run-checks', authorize(...MANAGE), runChecks);
router.post('/resolve-all', authorize(...MANAGE), [body('alert_type').optional({ values: 'falsy' }).isString().withMessage('validation.invalid'), validate], resolveMany);
router.patch('/:id/resolve', authorize(...MANAGE), [param('id').isInt(), validate], resolveAlert);
router.delete('/:id', authorize(...MANAGE), [param('id').isInt(), validate], deleteAlert);

export default router;