import Lead from '../models/Lead.js';
import LeadEditRequest, { EDITABLE_LEAD_FIELDS } from '../models/LeadEditRequest.js';
import ActivityLog from '../models/ActivityLog.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';

// Any role without canOwnLeads (Agent, Partner, Digital_TTL — see the block in
// leadController.js's updateLead), and only for a lead they themselves created —
// mirrors the createdBy-scoped read access in leadController.js's scopeForRead. This is
// the "raise a ticket instead of editing directly" workflow (addendum, 2026-07-30,
// generalized to the full permission-flag system in Chunk 13).
export async function createEditRequest(req, res, next) {
  if (req.user.canOwnLeads) {
    return next(new ApiError(403, 'You can edit this lead directly — no request needed'));
  }
  const lead = await Lead.findOne({ _id: req.params.id, createdBy: req.user.id, deletedAt: null });
  if (!lead) return next(new ApiError(404, 'Lead not found'));

  const { requestedChanges, reason } = req.body;
  const editRequest = await LeadEditRequest.create({
    lead: lead._id,
    requestedBy: req.user.id,
    requestedChanges,
    reason,
  });

  await ActivityLog.create({
    entityType: 'Lead',
    entityId: lead._id,
    action: 'edit_requested',
    activityType: 'EditRequested',
    performedBy: req.user.id,
    subject: `Edit requested: ${Object.keys(requestedChanges).join(', ')}`,
    outcome: reason,
    stageAtTime: lead.status,
    meta: { requestedChanges },
  });

  return ok(res, { editRequest }, 201);
}

// Review queue — gated at the route level by requirePermission('canEditConfig'), same
// convention as the duplicate-review queue and Counselor Management.
export async function listEditRequests(req, res) {
  const { status = 'pending' } = req.query;
  const query = status === 'all' ? {} : { status };
  const editRequests = await LeadEditRequest.find(query)
    .sort({ createdAt: -1 })
    .populate('lead', 'name leadCode status')
    .populate('requestedBy', 'name email role orgName')
    .populate('reviewedBy', 'name email');
  return ok(res, { editRequests });
}

export async function approveEditRequest(req, res, next) {
  const editRequest = await LeadEditRequest.findById(req.params.id);
  if (!editRequest) return next(new ApiError(404, 'Edit request not found'));
  if (editRequest.status !== 'pending') return next(new ApiError(400, 'Edit request already reviewed'));

  const lead = await Lead.findOne({ _id: editRequest.lead, deletedAt: null });
  if (!lead) return next(new ApiError(404, 'Lead not found'));

  // Re-check the allowlist at approval time too — never trust a stored request is
  // still a safe shape just because the validator checked it at submission.
  const safeChanges = {};
  for (const [key, value] of Object.entries(editRequest.requestedChanges)) {
    if (EDITABLE_LEAD_FIELDS.includes(key)) safeChanges[key] = value;
  }
  Object.assign(lead, safeChanges);
  lead.updatedBy = req.user.id;
  await lead.save();

  editRequest.status = 'approved';
  editRequest.reviewedBy = req.user.id;
  editRequest.reviewedAt = new Date();
  editRequest.reviewNotes = req.body.reviewNotes || '';
  await editRequest.save();

  await ActivityLog.create({
    entityType: 'Lead',
    entityId: lead._id,
    action: 'edit_approved',
    activityType: 'EditApproved',
    performedBy: req.user.id,
    subject: `Edit approved: ${Object.keys(safeChanges).join(', ')}`,
    stageAtTime: lead.status,
    meta: { requestedChanges: safeChanges, requestedBy: editRequest.requestedBy },
  });

  return ok(res, { editRequest, lead });
}

export async function rejectEditRequest(req, res, next) {
  const editRequest = await LeadEditRequest.findById(req.params.id);
  if (!editRequest) return next(new ApiError(404, 'Edit request not found'));
  if (editRequest.status !== 'pending') return next(new ApiError(400, 'Edit request already reviewed'));

  editRequest.status = 'rejected';
  editRequest.reviewedBy = req.user.id;
  editRequest.reviewedAt = new Date();
  editRequest.reviewNotes = req.body.reviewNotes || '';
  await editRequest.save();

  await ActivityLog.create({
    entityType: 'Lead',
    entityId: editRequest.lead,
    action: 'edit_rejected',
    activityType: 'EditRejected',
    performedBy: req.user.id,
    subject: 'Edit request rejected',
    outcome: editRequest.reviewNotes || null,
    meta: { requestedChanges: editRequest.requestedChanges },
  });

  return ok(res, { editRequest });
}
