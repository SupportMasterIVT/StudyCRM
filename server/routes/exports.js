import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import {
  exportLeads,
  exportCounselorPerformance,
  exportApplications,
  exportRevenue,
} from '../controllers/exportController.js';

const router = Router();

// canSeeAll-gated, same convention as Reports/Finance/Referral-KPIs/Admin-Dashboard —
// bulk PII export is at least as sensitive as viewing an aggregate dashboard.
router.use(requireAuth(['employee']), requirePermission('canSeeAll'));

router.get('/leads', asyncHandler(exportLeads));
router.get('/counselor-performance', asyncHandler(exportCounselorPerformance));
router.get('/applications', asyncHandler(exportApplications));
router.get('/revenue', asyncHandler(exportRevenue));

export default router;
