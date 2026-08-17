import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { listAlerts, resolveAlert, runJobsNow } from '../controllers/alertController.js';

const router = Router();

// canSeeAll-gated, same convention as Reports — org-wide visibility, not a per-lead
// concern any counsellor can own.
router.use(requireAuth(['employee']), requirePermission('canSeeAll'));

router.get('/', asyncHandler(listAlerts));
router.patch('/:id/resolve', asyncHandler(resolveAlert));
router.post('/run-jobs', asyncHandler(runJobsNow));

export default router;
