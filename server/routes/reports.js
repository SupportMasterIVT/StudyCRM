import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { getReportsOverview, getAdminDashboard } from '../controllers/reportController.js';

const router = Router();

router.get('/overview', requireAuth(['employee']), requirePermission('canSeeAll'), asyncHandler(getReportsOverview));
router.get('/admin-dashboard', requireAuth(['employee']), requirePermission('canSeeAll'), asyncHandler(getAdminDashboard));

export default router;
