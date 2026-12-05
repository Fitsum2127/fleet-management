import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, ROLES } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  publicList, listAnnouncements, createAnnouncement, updateAnnouncement, deleteAnnouncement,
} from '../../controllers/announcementController.js';

export const basePath = '/announcements';

const router = Router();
const MANAGE = [ROLES.ADMIN, ROLES.FLEET_MANAGER];

const rules = [
  body('title').trim().notEmpty().withMessage('validation.required').isLength({ max: 200 }).withMessage('validation.invalid'),
  body('body').trim().notEmpty().withMessage('validation.required').isLength({ max: 10000 }).withMessage('validation.invalid'),
  body('audience').optional({ values: 'falsy' }).isIn(['all', 'staff', 'drivers']).withMessage('validation.invalid'),
];

router.get('/public', publicList);

router.use(authenticate);

router.get('/', listAnnouncements);
router.post('/', authorize(...MANAGE), [...rules, validate], createAnnouncement);
router.put('/:id', authorize(...MANAGE), [param('id').isInt(), ...rules, validate], updateAnnouncement);
router.delete('/:id', authorize(...MANAGE), [param('id').isInt(), validate], deleteAnnouncement);

export default router;