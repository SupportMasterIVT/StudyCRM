import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireApiKey } from '../middleware/apiKeyAuth.js';
import { webhookRateLimiter } from '../middleware/rateLimiter.js';
import { wordpressLeadSchema } from '../utils/validators/webhookValidators.js';
import { handleWordPressLead } from '../controllers/webhookController.js';
import { env } from '../config/env.js';

const router = Router();

// 2026-08-07 — logs the exact raw payload WordPress sent, before validation touches
// it, so "what I posted from WP" can be compared directly against what arrived here
// — the single most useful thing for diagnosing an integration issue on their side
// vs. ours. Placed after requireApiKey (so this doesn't become a way to spam the
// server log with unauthenticated noise) but before validate() (so a request that
// gets rejected for a bad payload still shows up here, not just successful ones).
function logIncomingWebhook(req, res, next) {
  console.log(`[webhook] POST /wordpress received: ${JSON.stringify(req.body)}`);
  next();
}

router.post(
  '/wordpress',
  webhookRateLimiter,
  requireApiKey(env.webhookApiKey),
  logIncomingWebhook,
  validate(wordpressLeadSchema),
  asyncHandler(handleWordPressLead)
);

export default router;
