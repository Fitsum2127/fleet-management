import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { myNotifications, markRead, markAllRead } from '../controllers/notificationController.js';

const router = Router();
router.use(authenticate);
router.get('/', myNotifications);
router.patch('/read-all', markAllRead);
router.patch('/:id/read', markRead);
export default router;