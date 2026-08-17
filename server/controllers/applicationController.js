import Application from '../models/Application.js';
import Lead from '../models/Lead.js';
import ActivityLog from '../models/ActivityLog.js';
import TestScore from '../models/TestScore.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';

// Same access pattern as leads: a canSeeAll role sees every application, a counselor
// only sees applications they own.
function scopeToRole(req, baseQuery = {}) {
  const query = { ...baseQuery, deletedAt: null };
  if (!req.user.canSeeAll) {
    query.counselor = req.user.id;
  }
  return query;
}

export async function listApplications(req, res) {
  const { status, lead, page = 1, limit = 25 } = req.query;
  const query = scopeToRole(req);
  if (status) query.status = status;
  if (lead) query.lead = lead;

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(100, Math.max(1, Number(limit)));

  const [applications, total] = await Promise.all([
    Application.find(query)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate('lead', 'name email phone')
      .populate('counselor', 'name email'),
    Application.countDocuments(query),
  ]);

  return ok(res, { applications, total, page: pageNum, limit: limitNum });
}

export async function getApplication(req, res, next) {
  const application = await Application.findOne(scopeToRole(req, { _id: req.params.id }))
    .populate('lead', 'name email phone status')
    .populate('counselor', 'name email');
  if (!application) return next(new ApiError(404, 'Application not found'));
  return ok(res, { application });
}

// Created from a lead's detail view once it reaches the application stage
// (01_PROJECT_OVERVIEW.md #6) — a counselor may only do this for a lead they own.
export async function createApplication(req, res, next) {
  const { lead: leadId, destinationCountry, targetUniversity, targetCourse, intake } = req.body;

  const leadQuery = { _id: leadId, deletedAt: null };
  if (!req.user.canSeeAll) leadQuery.assignedTo = req.user.id;
  const lead = await Lead.findOne(leadQuery);
  if (!lead) return next(new ApiError(404, 'Lead not found'));

  const application = await Application.create({
    lead: lead._id,
    counselor: req.user.id,
    destinationCountry,
    targetUniversity,
    targetCourse,
    intake,
  });

  await ActivityLog.create({
    entityType: 'Application',
    entityId: application._id,
    action: 'created',
    // Not 'Created' — that's this app's Lead-creation type specifically; the blueprint
    // doesn't define a separate Application taxonomy, so this is the honest catch-all.
    activityType: 'Note',
    performedBy: req.user.id,
    subject: `Application started for ${lead.name}`,
    meta: { lead: lead.name },
  });

  // Chunk 27 — advisory only, confirmed with the user: no per-university minimum-score
  // data exists to check a number against, so a missing/expired test score warns
  // rather than blocking application creation (some courses/countries need none).
  const hasValidTestScore = await TestScore.exists({ lead: lead._id, deletedAt: null, status: 'Valid' });

  return ok(res, { application, testScoreWarning: !hasValidTestScore }, 201);
}

export async function updateApplication(req, res, next) {
  const application = await Application.findOne(scopeToRole(req, { _id: req.params.id }));
  if (!application) return next(new ApiError(404, 'Application not found'));

  // At most one chosen application per lead (16_BLUEPRINT_MODULES.md — the field the
  // gate for ACCEPT_DEPOSIT depends on). Unset it on every sibling first so this can
  // never drift into two applications both being "the" chosen one.
  if (req.body.isChosen === true) {
    await Application.updateMany(
      { lead: application.lead, _id: { $ne: application._id } },
      { $set: { isChosen: false } }
    );
  }

  Object.assign(application, req.body);
  await application.save();

  await ActivityLog.create({
    entityType: 'Application',
    entityId: application._id,
    action: 'updated',
    activityType: 'Note',
    performedBy: req.user.id,
    meta: req.body,
  });

  return ok(res, { application });
}
