import { Router } from 'express';
import { param, query } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { REPORT_KEYS } from '../../services/reportService.js';
import { catalog, runReport } from '../../controllers/reportController.js';

export const basePath = '/reports';

const router = Router();
const DATE = { format: 'YYYY-MM-DD', strictMode: true };
const ALLOWED = [ROLES.ADMIN, ROLES.FLEET_MANAGER, ROLES.FINANCE, ROLES.MECHANIC, ROLES.STOREKEEPER];

router.use(authenticate);

router.get('/', authorize(...ALLOWED), catalog);
router.get(
  '/:type',
  authorize(...ALLOWED),
  [
    param('type').isIn(REPORT_KEYS).withMessage('validation.invalid'),
    query('from').optional({ values: 'falsy' }).isDate(DATE).withMessage('validation.invalid'),
    query('to').optional({ values: 'falsy' }).isDate(DATE).withMessage('validation.invalid'),
    query('format').optional({ values: 'falsy' }).isIn(['json', 'xlsx', 'pdf']).withMessage('validation.invalid'),
    validate,
  ],
  runReport
);

export default router;