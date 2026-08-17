import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireApiKey } from '../middleware/apiKeyAuth.js';
import { webhookRateLimiter } from '../middleware/rateLimiter.js';
import { nextActionSchema } from '../utils/validators/trackerValidators.js';
import { updateNextAction, getMatchProfile } from '../controllers/trackerWebhookController.js';
import { env } from '../config/env.js';

// Chunk 36b — server-to-server routes for the separate tracker service (see
// ContextForAI/21_TRACKER_INTEGRATION.md). Gated on TRACKER_API_KEY, a distinct secret
// from the WordPress webhook's own key — requireApiKey is a factory specifically so these
// two integrations can't accidentally authenticate against each other's secret.
const router = Router();

router.patch(
  '/leads/:leadCode/next-action',
  webhookRateLimiter,
  requireApiKey(env.trackerApiKey),
  validate(nextActionSchema),
  asyncHandler(updateNextAction)
);

router.get(
  '/leads/:leadCode/match-profile',
  webhookRateLimiter,
  requireApiKey(env.trackerApiKey),
  asyncHandler(getMatchProfile)
);

export default router;
