import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { createTestScoreSchema, updateTestScoreSchema } from '../utils/validators/testScoreValidators.js';
import {
  listTestScores,
  getTestScore,
  createTestScore,
  updateTestScore,
} from '../controllers/testScoreController.js';

const router = Router();

router.use(requireAuth(['employee']));

router.get('/', asyncHandler(listTestScores));
router.post('/', validate(createTestScoreSchema), asyncHandler(createTestScore));
router.get('/:id', asyncHandler(getTestScore));
router.patch('/:id', validate(updateTestScoreSchema), asyncHandler(updateTestScore));

export default router;
