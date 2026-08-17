import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { reviewEditRequestSchema } from '../utils/validators/leadEditRequestValidators.js';
import { listEditRequests, approveEditRequest, rejectEditRequest } from '../controllers/leadEditRequestController.js';

const router = Router();

// canEditConfig-gated review queue — same convention as the duplicate-review queue
// (routes/duplicates.js) and Counselor Management.
router.use(requireAuth(['employee']), requirePermission('canEditConfig'));

router.get('/', asyncHandler(listEditRequests));
router.patch('/:id/approve', validate(reviewEditRequestSchema), asyncHandler(approveEditRequest));
router.patch('/:id/reject', validate(reviewEditRequestSchema), asyncHandler(rejectEditRequest));

export default router;
