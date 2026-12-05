import { Router } from 'express';
import { authenticate, authorize, ROLES } from '../middleware/auth.js';
import { adminSummary } from '../controllers/dashboardController.js';

const router = Router();
router.get('/admin', authenticate, authorize(ROLES.ADMIN), adminSummary);
export default router;