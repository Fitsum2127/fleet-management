import { Router } from 'express';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import {
  adminDashboard, fleetDashboard, departmentDashboard, driverDashboard,
  mechanicDashboard, financeDashboard, storeDashboard,
} from '../../controllers/dashboardsController.js';

export const basePath = '/dashboards';

const router = Router();

router.use(authenticate);

router.get('/admin', authorize(ROLES.ADMIN), adminDashboard);
router.get('/fleet', authorize(ROLES.ADMIN, ROLES.FLEET_MANAGER), fleetDashboard);
router.get('/department', authorize(ROLES.DEPT_HEAD), departmentDashboard);
router.get('/driver', authorize(ROLES.DRIVER), driverDashboard);
router.get('/mechanic', authorize(ROLES.MECHANIC), mechanicDashboard);
router.get('/finance', authorize(ROLES.ADMIN, ROLES.FINANCE), financeDashboard);
router.get('/store', authorize(ROLES.ADMIN, ROLES.STOREKEEPER), storeDashboard);

export default router;