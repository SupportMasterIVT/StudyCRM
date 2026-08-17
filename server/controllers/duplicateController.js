import Lead from '../models/Lead.js';
import DuplicateMatchLog from '../models/DuplicateMatchLog.js';
import ActivityLog from '../models/ActivityLog.js';
import { prepareMerge, executeMerge } from '../services/mergeService.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';

// Every lead still carrying an open duplicate flag — the work queue
// (12_BLUEPRINT_INTAKE_DUPLICATES.md: "Resolving open soft matches is itself a work
// queue"). Admin-only, matching every other cross-counsellor view in this app (no
// permission-flag system exists yet — that's Chunk 13).
export async function listDuplicateQueue(req, res) {
  // Explicit $in, not $ne: 'No' — leads created before this field existed on the
  // schema have it unset entirely, and Mongo's $ne treats "missing" as "not equal to
  // No," incorrectly pulling untouched old leads into the queue.
  const leads = await Lead.find({
    duplicateFlag: { $in: ['ALERT', 'REVIEW'] },
    deletedAt: null,
    status: { $ne: 'MERGED' },
  })
    .sort({ createdAt: -1 })
    .populate('assignedTo', 'name')
    .populate('duplicateOfLeadId', 'name leadCode email phone status');
  return ok(res, { leads });
}

// Read-only preview of what a merge would do — survivor/loser assignment and which
// fields actually conflict, for the operator to review before confirming.
export async function compareMerge(req, res) {
  const { idA, idB } = req.params;
  const { survivor, loser, conflicts } = await prepareMerge(idA, idB);
  return ok(res, { survivor, loser, conflicts });
}

export async function mergeLeads(req, res) {
  const { leadIdA, leadIdB, resolutions } = req.body;
  const survivor = await executeMerge({ idA: leadIdA, idB: leadIdB, resolutions, performedBy: req.user.id });

  // Merging resolves any still-open match-log rows tied to either lead — they're no
  // longer an actionable "is this a duplicate?" question once merged.
  await DuplicateMatchLog.updateMany(
    { incomingLeadId: { $in: [leadIdA, leadIdB] }, resolvedAt: null },
    { resolvedBy: req.user.id, resolvedAt: new Date() }
  );

  return ok(res, { lead: survivor });
}

// The lighter alternative to merging: the operator has looked at the match and decided
// these are genuinely two different people. Clears the flag without touching either
// record's data.
export async function resolveDuplicate(req, res, next) {
  const lead = await Lead.findOne({ _id: req.params.id, deletedAt: null });
  if (!lead) return next(new ApiError(404, 'Lead not found'));
  if (lead.duplicateFlag === 'No') {
    return next(new ApiError(400, 'This lead has no open duplicate flag'));
  }

  lead.duplicateFlag = 'No';
  lead.duplicateNotes = [lead.duplicateNotes, 'Resolved: distinct person'].filter(Boolean).join(' — ');
  lead.updatedBy = req.user.id;
  await lead.save();

  await DuplicateMatchLog.updateMany(
    { incomingLeadId: lead._id, resolvedAt: null },
    { resolvedBy: req.user.id, resolvedAt: new Date() }
  );

  await ActivityLog.create({
    entityType: 'Lead',
    entityId: lead._id,
    action: 'duplicate_resolved',
    activityType: 'Note',
    performedBy: req.user.id,
    subject: 'Confirmed as a distinct person',
    stageAtTime: lead.status,
    meta: { resolution: 'distinct_person' },
  });

  return ok(res, { lead });
}
