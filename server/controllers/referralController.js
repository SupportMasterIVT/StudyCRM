import Referral from '../models/Referral.js';
import Lead from '../models/Lead.js';
import ActivityLog from '../models/ActivityLog.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';

// Same access shape as Applications: a canSeeAll role sees every referral, a counsellor
// only sees ones touching a lead they own — either as the referrer or the new lead.
// Referral has no direct "owner" field of its own (unlike Application.counselor), so
// scoping goes through the caller's own assigned leads first.
async function scopeToRole(req, baseQuery = {}) {
  const query = { ...baseQuery, deletedAt: null };
  if (!req.user.canSeeAll) {
    const ownedLeadIds = await Lead.find({ assignedTo: req.user.id }).select('_id');
    const ids = ownedLeadIds.map((l) => l._id);
    query.$or = [{ referrerLead: { $in: ids } }, { newLead: { $in: ids } }];
  }
  return query;
}

// Converted is derived, never stored — same architecture decision as Chunk 17's
// canAdvance (computed from stageGate.js's getExitReadiness, never a parallel formula).
// A referral's conversion has one real source of truth: the referred lead's actual
// status. Storing a redundant boolean would risk the same "second copy drifts
// silently" problem this project avoids everywhere else.
function withConverted(referral) {
  const obj = referral.toObject ? referral.toObject() : referral;
  return { ...obj, converted: obj.newLead?.status === 'ENROLLED' };
}

export async function listReferrals(req, res) {
  const { recognitionStatus, newLead, referrerLead, page = 1, limit = 25 } = req.query;
  const query = await scopeToRole(req);
  if (recognitionStatus) query.recognitionStatus = recognitionStatus;
  if (newLead) query.newLead = newLead;
  if (referrerLead) query.referrerLead = referrerLead;

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(100, Math.max(1, Number(limit)));

  const [referrals, total] = await Promise.all([
    Referral.find(query)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate('referrerLead', 'name leadCode status')
      .populate('newLead', 'name leadCode status'),
    Referral.countDocuments(query),
  ]);

  return ok(res, { referrals: referrals.map(withConverted), total, page: pageNum, limit: limitNum });
}

export async function getReferral(req, res, next) {
  const query = await scopeToRole(req, { _id: req.params.id });
  const referral = await Referral.findOne(query)
    .populate('referrerLead', 'name leadCode status')
    .populate('newLead', 'name leadCode status');
  if (!referral) return next(new ApiError(404, 'Referral not found'));
  return ok(res, { referral: withConverted(referral) });
}

export async function createReferral(req, res, next) {
  const { newLead: newLeadId, referrerLead: referrerLeadId, referrerMobile, referrerName, askMoment, recognitionType, notes } = req.body;

  const newLeadQuery = { _id: newLeadId, deletedAt: null };
  if (!req.user.canSeeAll) newLeadQuery.assignedTo = req.user.id;
  const newLead = await Lead.findOne(newLeadQuery);
  if (!newLead) return next(new ApiError(404, 'New lead not found'));

  let referrerName_ = referrerName || '';
  let referrerStatus = '';
  if (referrerLeadId) {
    const referrerLead = await Lead.findOne({ _id: referrerLeadId, deletedAt: null });
    if (!referrerLead) return next(new ApiError(404, 'Referrer lead not found'));
    referrerName_ = referrerLead.name;
    referrerStatus = referrerLead.status;
  }

  const referral = await Referral.create({
    referrerLead: referrerLeadId || null,
    referrerName: referrerName_,
    referrerMobile: referrerMobile || '',
    referrerStatus,
    newLead: newLead._id,
    askMoment,
    recognitionType,
    notes,
  });

  await ActivityLog.create({
    entityType: 'Referral',
    entityId: referral._id,
    action: 'created',
    // No dedicated Referral taxonomy in the blueprint's Activity_Type enum — same
    // honest catch-all Chunk 22/23 used for Application/Transaction.
    activityType: 'Note',
    performedBy: req.user.id,
    subject: `Referral logged for ${newLead.name}`,
    meta: { newLead: newLead.name, referrerName: referrerName_ },
  });

  await referral.populate('referrerLead', 'name leadCode status');
  await referral.populate('newLead', 'name leadCode status');
  return ok(res, { referral: withConverted(referral) }, 201);
}

export async function updateReferral(req, res, next) {
  const query = await scopeToRole(req, { _id: req.params.id });
  const referral = await Referral.findOne(query);
  if (!referral) return next(new ApiError(404, 'Referral not found'));

  Object.assign(referral, req.body);
  await referral.save();

  await ActivityLog.create({
    entityType: 'Referral',
    entityId: referral._id,
    action: 'updated',
    activityType: 'Note',
    performedBy: req.user.id,
    meta: req.body,
  });

  await referral.populate('referrerLead', 'name leadCode status');
  await referral.populate('newLead', 'name leadCode status');
  return ok(res, { referral: withConverted(referral) });
}

// canSeeAll-gated (route-level) — org-wide analytics, same convention as
// Reports/Alerts/Finance. No date-range filtering — matches reportController.js's own
// current scope; date filters are Chunk 28's own bullet, not this chunk's.
export async function getReferralKPIs(req, res) {
  const [totalLeads, referredLeadsCount, referrals] = await Promise.all([
    Lead.countDocuments({ deletedAt: null }),
    Lead.countDocuments({ deletedAt: null, acquisitionSource: 'Referral' }),
    Referral.find({ deletedAt: null }).populate('newLead', 'status'),
  ]);

  const totalReferrals = referrals.length;
  const convertedCount = referrals.filter((r) => r.newLead?.status === 'ENROLLED').length;

  return ok(res, {
    totalLeads,
    referredLeadsCount,
    pctFromReferral: totalLeads ? Math.round((referredLeadsCount / totalLeads) * 100) : 0,
    totalReferrals,
    convertedCount,
    conversionRate: totalReferrals ? Math.round((convertedCount / totalReferrals) * 100) : 0,
  });
}
