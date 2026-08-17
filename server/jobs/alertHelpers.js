import Alert from '../models/Alert.js';
import AlertRule from '../models/config/AlertRule.js';

// Leads in any of these statuses are terminal-or-resolved — same list used by the churn
// check (leadController.js) and the deactivation guard (counselorController.js). Nothing
// alert-worthy remains on a lead once it's here.
export const TERMINAL_STATUSES = ['ENROLLED', 'ALUMNI', 'LOST', 'MERGED'];

const severityCache = new Map();
async function severityFor(alertCode) {
  if (!severityCache.has(alertCode)) {
    const rule = await AlertRule.findOne({ alertCode, active: true });
    severityCache.set(alertCode, rule?.severity || 'Medium');
  }
  return severityCache.get(alertCode);
}

// Idempotent — the acceptance bar every job must meet: only creates a new Open alert if
// one doesn't already exist for this (alertCode, entityId). A re-run never duplicates.
// Returns { alert, created } — `created` is what job files should count as "raised
// this sweep," distinct from "still flagged" (which is every lead the query matched,
// new or not) — conflating the two made an early version of this job's own reporting
// claim it "raised" an alert that had actually already been open since the last sweep.
export async function raiseAlert(alertCode, entityId, message, entityType = 'Lead') {
  const existing = await Alert.findOne({ alertCode, entityId, status: 'Open' });
  if (existing) {
    if (existing.message !== message) {
      existing.message = message;
      await existing.save();
    }
    return { alert: existing, created: false };
  }
  const severity = await severityFor(alertCode);
  const alert = await Alert.create({ alertCode, entityType, entityId, severity, message });
  return { alert, created: true };
}

// The counterpart: given the full set of entity ids a sweep just found still flagged,
// close every other Open alert of this code — "resolving the underlying condition
// closes the alert on the next sweep." resolvedBy stays null: this is an automatic
// closure, not a person's action.
export async function autoResolveStale(alertCode, stillFlaggedIds) {
  const stillFlagged = new Set(stillFlaggedIds.map(String));
  const openAlerts = await Alert.find({ alertCode, status: 'Open' }).select('_id entityId');
  const toClose = openAlerts.filter((a) => !stillFlagged.has(String(a.entityId))).map((a) => a._id);
  if (toClose.length === 0) return 0;
  await Alert.updateMany({ _id: { $in: toClose } }, { $set: { status: 'Resolved', resolvedAt: new Date() } });
  return toClose.length;
}
