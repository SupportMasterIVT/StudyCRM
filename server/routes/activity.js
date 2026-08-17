import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { listActivity } from '../controllers/activityController.js';

const router = Router();

router.get('/', requireAuth(['employee']), asyncHandler(listActivity));

export default router;
