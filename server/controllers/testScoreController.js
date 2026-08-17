import TestScore from '../models/TestScore.js';
import Lead from '../models/Lead.js';
import ActivityLog from '../models/ActivityLog.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';

// Same access pattern as Applications/Referrals: a canSeeAll role sees every test
// score, a counsellor only sees ones for a lead they own (resolved via their own
// assigned-lead ids first, since TestScore has no direct owner field of its own).
async function resolveScope(req, baseQuery = {}) {
  const query = { ...baseQuery, deletedAt: null };
  if (!req.user.canSeeAll) {
    const ownedLeadIds = await Lead.find({ assignedTo: req.user.id }).select('_id');
    query.lead = { $in: ownedLeadIds.map((l) => l._id) };
  }
  return query;
}

export async function listTestScores(req, res) {
  const { lead, status, testType, page = 1, limit = 25 } = req.query;
  const query = await resolveScope(req);
  if (lead) query.lead = lead;
  if (status) query.status = status;
  if (testType) query.testType = testType;

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(100, Math.max(1, Number(limit)));

  const [testScores, total] = await Promise.all([
    TestScore.find(query)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate('lead', 'name leadCode'),
    TestScore.countDocuments(query),
  ]);

  return ok(res, { testScores, total, page: pageNum, limit: limitNum });
}

export async function getTestScore(req, res, next) {
  const query = await resolveScope(req, { _id: req.params.id });
  const testScore = await TestScore.findOne(query).populate('lead', 'name leadCode');
  if (!testScore) return next(new ApiError(404, 'Test score not found'));
  return ok(res, { testScore });
}

export async function createTestScore(req, res, next) {
  const leadQuery = { _id: req.body.lead, deletedAt: null };
  if (!req.user.canSeeAll) leadQuery.assignedTo = req.user.id;
  const lead = await Lead.findOne(leadQuery);
  if (!lead) return next(new ApiError(404, 'Lead not found'));

  const testScore = await TestScore.create(req.body);

  await ActivityLog.create({
    entityType: 'TestScore',
    entityId: testScore._id,
    action: 'created',
    // No dedicated TestScore taxonomy in the blueprint's Activity_Type enum — same
    // honest catch-all Chunk 22/23/25 used for Application/Transaction/Referral.
    activityType: 'Note',
    performedBy: req.user.id,
    subject: `${testScore.testType} score logged for ${lead.name}`,
    meta: { lead: lead.name, testType: testScore.testType, status: testScore.status },
  });

  await testScore.populate('lead', 'name leadCode');
  return ok(res, { testScore }, 201);
}

export async function updateTestScore(req, res, next) {
  const query = await resolveScope(req, { _id: req.params.id });
  const testScore = await TestScore.findOne(query);
  if (!testScore) return next(new ApiError(404, 'Test score not found'));

  Object.assign(testScore, req.body);
  await testScore.save();

  await ActivityLog.create({
    entityType: 'TestScore',
    entityId: testScore._id,
    action: 'updated',
    activityType: 'Note',
    performedBy: req.user.id,
    meta: req.body,
  });

  await testScore.populate('lead', 'name leadCode');
  return ok(res, { testScore });
}
