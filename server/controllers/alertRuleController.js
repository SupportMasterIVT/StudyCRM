import AlertRule from '../models/config/AlertRule.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';

// Chunk 30 — AlertRule had zero routes/controllers before this chunk, not even a read
// endpoint. canEditConfig-gated (routes/config.js), same convention as the other
// config models' admin endpoints alongside it.
export async function listAlertRules(req, res) {
  const alertRules = await AlertRule.find({}).sort({ alertCode: 1 });
  return ok(res, { alertRules });
}

export async function updateAlertRule(req, res, next) {
  const alertRule = await AlertRule.findById(req.params.id);
  if (!alertRule) return next(new ApiError(404, 'Alert rule not found'));
  Object.assign(alertRule, req.body);
  await alertRule.save();
  return ok(res, { alertRule });
}
