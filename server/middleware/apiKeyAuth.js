import { ApiError } from './errorHandler.js';

// Shared-secret check for server-to-server webhooks (WordPress, the tracker integration,
// and later Exotel) — per 02_ARCHITECTURE.md rule 3, reject anything without the key
// before touching the DB. Accepts the key under any of these header names — the
// WordPress CRM Bridge snippet sends the same secret under X-Webhook-Secret (and
// Authorization: Bearer) rather than X-Api-Key, so this checks all three instead of
// requiring the caller to match one specific header name.
//
// 2026-08-08 — generalized into a factory (was hardcoded to env.webhookApiKey) so a
// second, genuinely different caller (the tracker integration, Chunk 36b) can be gated
// on its own separate secret instead of reusing the WordPress one. Each caller passes
// the specific secret it expects; routes/webhooks.js passes env.webhookApiKey unchanged.
export function requireApiKey(expectedKey) {
  return function (req, res, next) {
    if (!expectedKey) {
      return next(new ApiError(503, 'This integration is not configured'));
    }
    const bearerMatch = /^Bearer\s+(.+)$/i.exec(req.headers['authorization'] || '');
    const key = req.headers['x-api-key'] || req.headers['x-webhook-secret'] || bearerMatch?.[1];
    if (!key || key !== expectedKey) {
      return next(new ApiError(401, 'Invalid or missing API key'));
    }
    next();
  };
}
