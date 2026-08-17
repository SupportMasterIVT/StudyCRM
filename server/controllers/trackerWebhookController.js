import Lead from '../models/Lead.js';
import ActivityLog from '../models/ActivityLog.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';
import { buildMatchProfile } from '../services/trackerMatchProfile.js';

// Chunk 36b — the tracker (a separate FastAPI service, see
// ContextForAI/21_TRACKER_INTEGRATION.md) pushes a next action onto a Lead when a
// counsellor acknowledges a deadline alert. No authenticated counsellor exists on this
// external-intake-style path, same as the WordPress webhook and MxChat poller — the
// ActivityLog entry below is actor-less, matching leadIntakeService.js's own convention.
export async function updateNextAction(req, res) {
  const lead = await Lead.findOne({ leadCode: req.params.leadCode });
  if (!lead) throw new ApiError(404, `No lead found with leadCode ${req.params.leadCode}`);

  lead.nextAction = req.body.nextAction;
  if (req.body.nextFollowUpDate !== undefined) {
    lead.nextFollowUpDate = req.body.nextFollowUpDate;
  }
  await lead.save();

  await ActivityLog.create({
    entityType: 'Lead',
    entityId: lead._id,
    action: 'tracker_next_action_set',
    activityType: 'Note',
    channel: 'tracker',
    subject: req.body.nextAction,
    stageAtTime: lead.status,
    meta: { source: 'tracker' },
  });

  return ok(res, { leadCode: lead.leadCode, nextAction: lead.nextAction, nextFollowUpDate: lead.nextFollowUpDate });
}

// Chunk 36b — shapes a Lead's profile exactly for the tracker's own MatchRequest schema
// (app/schemas.py in the tracker project), so the tracker doesn't need to know anything
// about the CRM's internal field names.
export async function getMatchProfile(req, res) {
  const lead = await Lead.findOne({ leadCode: req.params.leadCode });
  if (!lead) throw new ApiError(404, `No lead found with leadCode ${req.params.leadCode}`);

  return ok(res, await buildMatchProfile(lead));
}
