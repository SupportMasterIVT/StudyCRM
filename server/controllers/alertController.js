import Alert from '../models/Alert.js';
import Lead from '../models/Lead.js';
import { runAllJobs, runJob, JOBS } from '../jobs/scheduler.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';

// Chunk 20 — canSeeAll-gated (route-level), same reasoning as Reports: this is org-wide
// visibility, not scoped to one counsellor's own leads. Populates the entity manually
// (not a Mongoose .populate, since entityType could in principle be something other
// than Lead later) rather than assuming every alert is lead-shaped forever.
export async function listAlerts(req, res) {
  const { status = 'Open', severity } = req.query;
  const query = {};
  if (status !== 'all') query.status = status;
  if (severity) query.severity = severity;

  const alerts = await Alert.find(query).sort({ severity: 1, createdAt: -1 }).populate('resolvedBy', 'name');

  const leadIds = alerts.filter((a) => a.entityType === 'Lead').map((a) => a.entityId);
  const leads = await Lead.find({ _id: { $in: leadIds } }).select('name leadCode status assignedTo');
  const leadsById = Object.fromEntries(leads.map((l) => [String(l._id), l]));

  const enriched = alerts.map((a) => ({
    ...a.toObject(),
    entity: a.entityType === 'Lead' ? leadsById[String(a.entityId)] || null : null,
  }));

  return ok(res, { alerts: enriched });
}

export async function resolveAlert(req, res, next) {
  const alert = await Alert.findOne({ _id: req.params.id });
  if (!alert) return next(new ApiError(404, 'Alert not found'));
  if (alert.status === 'Resolved') return next(new ApiError(400, 'Alert is already resolved'));

  alert.status = 'Resolved';
  alert.resolvedAt = new Date();
  alert.resolvedBy = req.user.id;
  await alert.save();

  return ok(res, { alert });
}

// Manual on-demand sweep — the same code path the cron scheduler itself calls
// (server/jobs/scheduler.js), never a second implementation. Useful for ops (force a
// sweep without waiting for the next cadence) as well as verification.
export async function runJobsNow(req, res, next) {
  const { code } = req.body;
  if (code && !JOBS[code]) return next(new ApiError(400, `Unknown job code: ${code}`));
  const results = code ? { [code]: await runJob(code) } : await runAllJobs();
  return ok(res, { results });
}
