import { Router } from 'express';
import { authenticate, authorize, ROLES } from '../middleware/auth.js';
import { listAuditLogs } from '../controllers/auditController.js';

const router = Router();
router.get('/', authenticate, authorize(ROLES.ADMIN), listAuditLogs);
export default router;