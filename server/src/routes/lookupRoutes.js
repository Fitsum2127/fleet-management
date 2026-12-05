import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { getRoles, getDepartments } from '../controllers/lookupController.js';

const router = Router();
router.use(authenticate);
router.get('/roles', getRoles);
router.get('/departments', getDepartments);
export default router;