import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { mergeLeadsSchema } from '../utils/validators/duplicateValidators.js';
import { listDuplicateQueue, compareMerge, mergeLeads, resolveDuplicate } from '../controllers/duplicateController.js';

const router = Router();

// canMerge-gated — merge and the review queue are cross-counsellor actions.
router.use(requireAuth(['employee']), requirePermission('canMerge'));

router.get('/', asyncHandler(listDuplicateQueue));
router.get('/compare/:idA/:idB', asyncHandler(compareMerge));
router.post('/merge', validate(mergeLeadsSchema), asyncHandler(mergeLeads));
router.post('/:id/resolve', asyncHandler(resolveDuplicate));

export default router;
