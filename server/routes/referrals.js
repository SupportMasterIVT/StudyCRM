import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { createReferralSchema, updateReferralSchema } from '../utils/validators/referralValidators.js';
import {
  listReferrals,
  getReferral,
  createReferral,
  updateReferral,
  getReferralKPIs,
} from '../controllers/referralController.js';

const router = Router();

router.use(requireAuth(['employee']));

// canSeeAll-gated org-wide analytics, same convention as Reports/Alerts/Finance — must
// come before /:id (same route-order lesson Chunk 23's transactions.js already learned).
router.get('/kpis', requirePermission('canSeeAll'), asyncHandler(getReferralKPIs));

router.get('/', asyncHandler(listReferrals));
router.post('/', validate(createReferralSchema), asyncHandler(createReferral));
router.get('/:id', asyncHandler(getReferral));
router.patch('/:id', validate(updateReferralSchema), asyncHandler(updateReferral));

export default router;
