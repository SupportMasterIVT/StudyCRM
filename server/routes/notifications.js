import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { listNotifications, markRead, markAllRead } from '../controllers/notificationController.js';

const router = Router();

// Personal to every employee — no permission gate, unlike Alerts' canSeeAll gate.
router.use(requireAuth(['employee']));

router.get('/', asyncHandler(listNotifications));
router.patch('/read-all', asyncHandler(markAllRead));
router.patch('/:id/read', asyncHandler(markRead));

export default router;
