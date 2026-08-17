import bcrypt from 'bcryptjs';
import Counselor from '../models/Counselor.js';
import Lead, { LeadStatuses } from '../models/Lead.js';
import ActivityLog from '../models/ActivityLog.js';
import { notifyCounselor } from '../services/notificationService.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';

// Admin-only screen (01_PROJECT_OVERVIEW.md: admin "manages counselor accounts").
export async function listCounselors(req, res) {
  const [counselors, leadCounts] = await Promise.all([
    Counselor.find({ deletedAt: null }).select('-passwordHash').sort({ name: 1 }),
    Lead.aggregate([
      { $match: { deletedAt: null, assignedTo: { $ne: null } } },
      { $group: { _id: '$assignedTo', count: { $sum: 1 } } },
    ]),
  ]);

  const countsById = Object.fromEntries(leadCounts.map((c) => [String(c._id), c.count]));
  const withCounts = counselors.map((c) => ({
    ...c.toObject(),
    leadCount: countsById[String(c._id)] || 0,
  }));

  return ok(res, { counselors: withCounts });
}

// Per-counselor detail view (Counselor Management → click a row) — same conversion-rate
// math as reportController.getReportsOverview's byCounselor breakdown, just scoped to one
// counselor and broken down further by status/source. Churned leads are excluded from
// the pipeline breakdown, same convention as listLeads/getLeadStats (they've moved to the
// shared trainee practice pool, not this counselor's active queue).
export async function getCounselorStats(req, res, next) {
  const counselor = await Counselor.findOne({ _id: req.params.id, deletedAt: null }).select('-passwordHash');
  if (!counselor) return next(new ApiError(404, 'Counselor not found'));

  const query = { deletedAt: null, assignedTo: counselor._id, isChurned: { $ne: true } };
  const [statusRows, sourceRows, total, enrolled, churnedCount] = await Promise.all([
    Lead.aggregate([{ $match: query }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Lead.aggregate([{ $match: query }, { $group: { _id: '$source', count: { $sum: 1 } } }]),
    Lead.countDocuments(query),
    Lead.countDocuments({ ...query, status: 'ENROLLED' }),
    Lead.countDocuments({ deletedAt: null, assignedTo: counselor._id, isChurned: true }),
  ]);

  const byStatus = Object.fromEntries(LeadStatuses.map((status) => [status, 0]));
  for (const row of statusRows) byStatus[row._id] = row.count;

  const bySource = sourceRows.map((row) => ({ source: row._id, count: row.count }));

  return ok(res, {
    counselor,
    totalLeads: total,
    enrolledCount: enrolled,
    conversionRate: total ? Math.round((enrolled / total) * 100) : 0,
    churnedCount,
    byStatus,
    bySource,
  });
}

export async function createCounselor(req, res, next) {
  const { name, email, phone, password, role, isTrainee, orgName } = req.body;

  const existing = await Counselor.findOne({ email });
  if (existing) return next(new ApiError(409, 'A counselor with this email already exists'));

  const passwordHash = await bcrypt.hash(password, 10);
  // Admin-created accounts (including an Agent/Partner an admin creates directly) start
  // `active` immediately — schema default — unlike the self-service signup path in
  // authController.agentPartnerSignup, which explicitly sets `pending_approval`.
  const counselor = await Counselor.create({ name, email, phone, passwordHash, role, isTrainee, orgName });

  const { passwordHash: _omit, ...safe } = counselor.toObject();
  return ok(res, { counselor: safe }, 201);
}

// Addendum, 2026-07-30 — self-service Agent/Partner accounts sit here until an admin
// reviews them (15_BLUEPRINT_ALERTS_ROLES.md). Must be registered before any '/:id'
// route so Express doesn't treat "pending" as a counselor id.
export async function listPendingApprovals(req, res) {
  const pending = await Counselor.find({ accountStatus: 'pending_approval', deletedAt: null })
    .select('-passwordHash')
    .sort({ createdAt: 1 });
  return ok(res, { pending });
}

export async function approveAccount(req, res, next) {
  const counselor = await Counselor.findOne({ _id: req.params.id, deletedAt: null });
  if (!counselor) return next(new ApiError(404, 'Account not found'));
  if (counselor.accountStatus !== 'pending_approval') {
    return next(new ApiError(400, 'Account is not awaiting approval'));
  }

  counselor.accountStatus = 'active';
  counselor.approvedBy = req.user.id;
  counselor.approvedAt = new Date();
  await counselor.save();

  const { passwordHash: _omit, ...safe } = counselor.toObject();
  return ok(res, { counselor: safe });
}

export async function rejectAccount(req, res, next) {
  const counselor = await Counselor.findOne({ _id: req.params.id, deletedAt: null });
  if (!counselor) return next(new ApiError(404, 'Account not found'));
  if (counselor.accountStatus !== 'pending_approval') {
    return next(new ApiError(400, 'Account is not awaiting approval'));
  }

  counselor.accountStatus = 'rejected';
  await counselor.save();

  const { passwordHash: _omit, ...safe } = counselor.toObject();
  return ok(res, { counselor: safe });
}

// ENROLLED/ALUMNI/LOST/MERGED are the terminal-or-resolved statuses (same list
// leadController.js's churn check uses) — a lead sitting in any other status still
// needs an owner, so deactivation must not leave it stranded.
const NON_TERMINAL_LEAD_STATUSES_EXCLUDED = ['ENROLLED', 'ALUMNI', 'LOST', 'MERGED'];

export async function updateCounselor(req, res, next) {
  const counselor = await Counselor.findOne({ _id: req.params.id, deletedAt: null });
  if (!counselor) return next(new ApiError(404, 'Counselor not found'));

  // Chunk 14 — name/phone/email are now editable too; email still has to stay unique,
  // same check createCounselor already does at creation time (avoids an ugly raw
  // duplicate-key error surfacing instead of a clean 409).
  if (req.body.email && req.body.email !== counselor.email) {
    const existing = await Counselor.findOne({ email: req.body.email, _id: { $ne: counselor._id } });
    if (existing) return next(new ApiError(409, 'A counselor with this email already exists'));
  }

  // 15_BLUEPRINT_ALERTS_ROLES.md: deactivating a user must reassign their leads first.
  if (req.body.isActive === false && counselor.isActive) {
    const activeLeadCount = await Lead.countDocuments({
      assignedTo: counselor._id,
      deletedAt: null,
      status: { $nin: NON_TERMINAL_LEAD_STATUSES_EXCLUDED },
    });
    if (activeLeadCount > 0) {
      return next(
        new ApiError(
          409,
          `Reassign this counselor's ${activeLeadCount} active lead(s) before deactivating them`
        )
      );
    }
  }

  Object.assign(counselor, req.body);
  await counselor.save();

  const { passwordHash: _omit, ...safe } = counselor.toObject();
  return ok(res, { counselor: safe });
}

// Chunk 14 — the actual "reassignment workflow" the deactivation block above was always
// missing a way to complete: bulk-moves every one of this counselor's non-terminal leads
// to another counsellor in one action, instead of requiring the admin to open each lead
// individually. Writes one ActivityLog entry per lead, same convention (and same
// human-readable `meta.assignedTo` resolution) as updateLead's single-lead reassignment.
export async function reassignLeads(req, res, next) {
  const { toCounselorId } = req.body;

  const [from, to] = await Promise.all([
    Counselor.findOne({ _id: req.params.id, deletedAt: null }),
    Counselor.findOne({ _id: toCounselorId, deletedAt: null }),
  ]);
  if (!from) return next(new ApiError(404, 'Counselor not found'));
  if (!to) return next(new ApiError(404, 'Target counselor not found'));
  if (!to.isActive) return next(new ApiError(400, 'Target counselor is not active'));
  if (!to.canOwnLeads) return next(new ApiError(400, 'Target counselor cannot own leads'));
  if (String(from._id) === String(to._id)) return next(new ApiError(400, 'Already assigned to this counselor'));

  const leads = await Lead.find({
    assignedTo: from._id,
    deletedAt: null,
    status: { $nin: NON_TERMINAL_LEAD_STATUSES_EXCLUDED },
  });

  await Promise.all(
    leads.map(async (lead) => {
      lead.assignedTo = to._id;
      lead.callCountSinceLastProgress = 0;
      lead.updatedBy = req.user.id;
      await lead.save();
      await ActivityLog.create({
        entityType: 'Lead',
        entityId: lead._id,
        action: 'updated',
        activityType: 'Note',
        performedBy: req.user.id,
        subject: `Bulk-reassigned from ${from.name} to ${to.name}`,
        stageAtTime: lead.status,
        meta: { assignedTo: to.name },
      });
    })
  );

  if (leads.length > 0) {
    notifyCounselor(to._id, {
      type: 'Assignment',
      title: 'Leads reassigned to you',
      body: `${leads.length} lead(s) reassigned to you from ${from.name}`,
    }).catch((err) => console.error('[notifications] bulk reassignment notification failed:', err));
  }

  return ok(res, { reassignedCount: leads.length });
}
