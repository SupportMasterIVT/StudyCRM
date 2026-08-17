import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { createApplicationSchema, updateApplicationSchema } from '../utils/validators/applicationValidators.js';
import {
  listApplications,
  getApplication,
  createApplication,
  updateApplication,
} from '../controllers/applicationController.js';

const router = Router();

router.use(requireAuth(['employee']));

router.get('/', asyncHandler(listApplications));
router.post('/', validate(createApplicationSchema), asyncHandler(createApplication));
router.get('/:id', asyncHandler(getApplication));
router.patch('/:id', validate(updateApplicationSchema), asyncHandler(updateApplication));

export default router;
