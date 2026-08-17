import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import {
  createCounselorSchema,
  updateCounselorSchema,
  reassignLeadsSchema,
} from '../utils/validators/counselorValidators.js';
import {
  listCounselors,
  getCounselorStats,
  createCounselor,
  updateCounselor,
  reassignLeads,
  listPendingApprovals,
  approveAccount,
  rejectAccount,
} from '../controllers/counselorController.js';

const router = Router();

router.use(requireAuth(['employee']), requirePermission('canEditConfig'));

router.get('/', asyncHandler(listCounselors));
router.post('/', validate(createCounselorSchema), asyncHandler(createCounselor));
// Must come before /:id routes so Express doesn't treat "pending" as a counselor id.
router.get('/pending', asyncHandler(listPendingApprovals));
router.get('/:id/stats', asyncHandler(getCounselorStats));
router.patch('/:id', validate(updateCounselorSchema), asyncHandler(updateCounselor));
router.patch('/:id/reassign-leads', validate(reassignLeadsSchema), asyncHandler(reassignLeads));
router.patch('/:id/approve', asyncHandler(approveAccount));
router.patch('/:id/reject', asyncHandler(rejectAccount));

export default router;
