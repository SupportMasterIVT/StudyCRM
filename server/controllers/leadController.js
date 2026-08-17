import mongoose from 'mongoose';
import Lead, { LeadStatuses, LeadPipelineOrder } from '../models/Lead.js';
import FollowUp from '../models/FollowUp.js';
import ActivityLog from '../models/ActivityLog.js';
import Counselor from '../models/Counselor.js';
import Referral from '../models/Referral.js';
import { normalizePhone } from '../utils/dedupKey.js';
import { PRIVACY_NOTICE_VERSION } from '../config/consent.js';
import { escapeRegex } from '../utils/escapeRegex.js';
import { checkDuplicate, checkAndLogDuplicate, duplicateFieldsFromResult, linkDuplicateLog } from '../services/duplicateEngine.js';
import { evaluateTransition, getExitReadiness } from '../services/stageGate.js';
import { resolveCountryProcess } from '../services/countryProcessEngine.js';
import { syncDocumentRequirements } from '../services/leadDocumentEngine.js';
import { getAdmissionChecklist } from '../services/admissionChecklist.js';
import { notifyCounselor } from '../services/notificationService.js';
import { recalculateAndSaveLeadScore } from '../services/scoringEngine.js';
import { provisionStudentForLead } from '../services/studentProvisioning.js';
import { buildMatchProfile } from '../services/trackerMatchProfile.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';
import { env } from '../config/env.js';

// Agent/Partner role names, kept for messaging and the self-service-signup schema
// (addendum, 2026-07-30, see 15_BLUEPRINT_ALERTS_ROLES.md) — but access control below
// is now driven by permission flags (Chunk 13), not this list. Any role without
// `canOwnLeads` (Agent, Partner, and now Digital_TTL too) is scoped by createdBy rather
// than assignedTo, and blocked outright from every mutating endpoint (updateLead,
// createFollowUp) — a correction goes through a LeadEditRequest ticket instead
// (leadEditRequestController.js).
export const THIRD_PARTY_ROLES = ['agent', 'partner'];

// canSeeAll sees every lead; canOwnLeads (without canSeeAll) only sees leads assigned to
// them; neither flag (Agent/Partner/Digital_TTL) only sees leads they personally created
// (read-only — see the explicit blocks in updateLead/createFollowUp below). Merged leads
// (Chunk 8) are excluded from the regular list/stats views — they're superseded, not
// deleted, and still reachable directly via getLead (scopeForRead/
// scopeToRoleOrChurnedTrainee below intentionally do NOT apply this exclusion, so
// opening one by id still works and can show a "merged into X" banner).
function scopeToRole(req, baseQuery = {}) {
  const query = { ...baseQuery, deletedAt: null, status: { $ne: 'MERGED' } };
  if (req.user.canSeeAll) return query;
  if (!req.user.canOwnLeads) {
    query.createdBy = req.user.id;
  } else {
    query.assignedTo = req.user.id;
  }
  return query;
}

// Like scopeToRole, but a trainee may also open/act on a churned lead even when it
// isn't assigned to them — churned leads are a shared practice pool for trainees
// (02_ARCHITECTURE.md), not tied to the original counselor's queue. Deliberately NOT
// given the createdBy-only branch — this scope backs the mutating endpoints
// (updateLead, createFollowUp), which non-owning roles must never reach; see
// scopeForRead below for their read-only equivalent.
function scopeToRoleOrChurnedTrainee(req, baseQuery = {}) {
  const query = { ...baseQuery, deletedAt: null };
  if (!req.user.canSeeAll) {
    query.$or = req.user.isTrainee
      ? [{ assignedTo: req.user.id }, { isChurned: true }]
      : [{ assignedTo: req.user.id }];
  }
  return query;
}

// getLead's scope: like scopeToRoleOrChurnedTrainee, but a non-owning role (Agent,
// Partner, Digital_TTL) can read a lead they created (status/stage only — no mutating
// endpoint uses this function).
function scopeForRead(req, baseQuery = {}) {
  const query = { ...baseQuery, deletedAt: null };
  if (req.user.canSeeAll) return query;
  if (!req.user.canOwnLeads) {
    query.createdBy = req.user.id;
  } else {
    query.$or = req.user.isTrainee
      ? [{ assignedTo: req.user.id }, { isChurned: true }]
      : [{ assignedTo: req.user.id }];
  }
  return query;
}


export async function listLeads(req, res) {
  const { status, assignedTo, search, followUp, unattended, page = 1, limit = 25 } = req.query;
  const query = scopeToRole(req);
  // Churned leads move out of the regular queue into the dedicated trainee pool
  // (GET /api/leads/churned) — never shown in the normal list, for anyone.
  query.isChurned = { $ne: true };
  if (status) query.status = status;
  // A canSeeAll role may further filter by a specific counselor, or by unassigned leads
  // ('unassigned' maps to assignedTo: null, matching the field's default); a counselor's
  // own scope is already fixed and can't be widened here.
  if (assignedTo && req.user.canSeeAll) {
    query.assignedTo = assignedTo === 'unassigned' ? null : assignedTo;
  }
  if (search) {
    const re = new RegExp(escapeRegex(search), 'i');
    query.$or = [{ name: re }, { email: re }, { phone: re }];
  }
  if (followUp === 'today' || followUp === 'pending') {
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    const startOfTomorrow = new Date(startOfToday);
    startOfTomorrow.setUTCDate(startOfTomorrow.getUTCDate() + 1);
    query.nextFollowUpDate =
      followUp === 'today'
        ? { $gte: startOfToday, $lt: startOfTomorrow }
        : { $ne: null, $lt: startOfTomorrow }; // 'pending' = due today or overdue
  }
  // A lead with zero logged FollowUps ever, regardless of status/date filters above.
  if (unattended === 'true') {
    const attendedLeadIds = await FollowUp.distinct('lead');
    query._id = { $nin: attendedLeadIds };
  }

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(100, Math.max(1, Number(limit)));

  const [leads, total] = await Promise.all([
    Lead.find(query)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate('assignedTo', 'name email'),
    Lead.countDocuments(query),
  ]);

  return ok(res, { leads, total, page: pageNum, limit: limitNum });
}

export async function getLeadStats(req, res) {
  const query = scopeToRole(req);
  query.isChurned = { $ne: true };
  // Model.aggregate() does NOT auto-cast query values the way Model.find() does — a plain
  // string assignedTo (from the JWT) would never match a stored ObjectId in a $match stage,
  // silently zeroing out every counselor's dashboard stats. Cast explicitly. Same bug class
  // applies to createdBy now that Agent/Partner are scoped by it (addendum, 2026-07-30).
  if (query.assignedTo) query.assignedTo = new mongoose.Types.ObjectId(query.assignedTo);
  if (query.createdBy) query.createdBy = new mongoose.Types.ObjectId(query.createdBy);
  const rows = await Lead.aggregate([{ $match: query }, { $group: { _id: '$status', count: { $sum: 1 } } }]);

  const counts = Object.fromEntries(LeadStatuses.map((status) => [status, 0]));
  let total = 0;
  for (const row of rows) {
    counts[row._id] = row.count;
    total += row.count;
  }

  return ok(res, { counts, total });
}

export async function getLead(req, res, next) {
  const lead = await Lead.findOne(scopeForRead(req, { _id: req.params.id }))
    .populate('assignedTo', 'name email')
    // So a merged lead's own page can show "merged into X" (Chunk 8) without a
    // second round-trip.
    .populate('duplicateOfLeadId', 'name leadCode');
  if (!lead) return next(new ApiError(404, 'Lead not found'));
  return ok(res, { lead });
}

// Chunk 17 — same read scoping as getLead itself.
export async function getLeadChecklist(req, res, next) {
  const lead = await Lead.findOne(scopeForRead(req, { _id: req.params.id }));
  if (!lead) return next(new ApiError(404, 'Lead not found'));
  const checklist = await getAdmissionChecklist(lead);
  return ok(res, { checklist });
}

// Chunk 36d — the CRM side of the tracker connection calling outward, the reverse
// direction of 36b/36c's tracker-calls-in routes. On-demand only (a counsellor clicks
// "Find Matching Programmes" on Lead Detail) — never called automatically on page load,
// so an unreachable/unconfigured tracker never slows down or breaks viewing a lead.
export async function getTrackerMatches(req, res, next) {
  const lead = await Lead.findOne(scopeForRead(req, { _id: req.params.id }));
  if (!lead) return next(new ApiError(404, 'Lead not found'));
  if (!env.trackerBaseUrl || !env.trackerApiKey) {
    return next(new ApiError(503, 'Tracker integration is not configured'));
  }

  const profile = await buildMatchProfile(lead);
  let trackerRes;
  try {
    trackerRes = await fetch(`${env.trackerBaseUrl}/match`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Api-Key': env.trackerApiKey },
      body: JSON.stringify({ ...profile, need_scholarship: true }),
      // 60s, not 10s -- the tracker runs on Render's free tier too and can take 20-30s+
      // to wake from a cold start if it's been idle. Confirmed live: a real cold start
      // took ~23s, well past the original 10s timeout, causing a false "unreachable" 502
      // on a tracker that was actually fine, just asleep.
      signal: AbortSignal.timeout(60000),
    });
  } catch (err) {
    return next(new ApiError(502, `Could not reach the tracker service: ${err.message}`));
  }
  if (!trackerRes.ok) {
    return next(new ApiError(502, `Tracker returned an error (HTTP ${trackerRes.status})`));
  }
  const matchResult = await trackerRes.json();
  return ok(res, { profile, ...matchResult });
}

// Read-only preview for the two-step intake flow (Chunk 7) — never writes a match-log
// row itself (same "preview has no side effects" convention as leadImportController's
// previewImport). The authoritative, logged check happens in createLead below, at
// actual creation time — this just lets the UI show possible matches *before* the
// counsellor decides whether to proceed.
export async function previewLeadDuplicate(req, res) {
  const { name, email, phone, city, dob, parentMobile, altPhone, altEmail } = req.body;
  const result = await checkDuplicate({ name, email, phone, city, dob, parentMobile, altPhone, altEmail });

  return ok(res, {
    tier: result.tier,
    rulesFired: result.rulesFired,
    matches: result.matches.map(({ lead, rules }) => ({
      id: lead._id,
      leadCode: lead.leadCode,
      name: lead.name,
      email: lead.email,
      phone: lead.phone,
      city: lead.city,
      status: lead.status,
      rules,
    })),
  });
}

export async function createLead(req, res) {
  const {
    name, email, phone, assignedTo,
    acquisitionSource, sourceDetail, campaignEvent, dob, gender,
    altPhone, altEmail, city, areaSociety, state,
    highestQualification, qualificationSpecialization, passingYear,
    tenthMarks, tenthBoard, tenthPassingYear,
    twelfthMarks, twelfthBoard, twelfthPassingYear,
    diplomaAfterLevel, diplomaMarks, diplomaBoard, diplomaPassingYear,
    bachelorsAfterLevel, bachelorsMarks, bachelorsBoard, bachelorsPassingYear,
    mastersMarks, mastersBoard, mastersPassingYear,
    phdMarks, phdBoard, phdPassingYear,
    targetCountry1, additionalTargetCountries, targetIntake, targetCourseLevel, targetField, budgetRange,
    parentName, parentMobile, parentEmail,
    priority, nextAction, nextFollowUpDate,
    consentDataProcessing, consentMarketing, consentShareUniversity, notes,
    referrerLeadId, referrerMobile,
  } = req.body;

  // Chunk 25 — the blueprint's own intake rule: "if Source = Referral, require
  // Referrer_Lead_ID or the referrer's mobile." Checked before the duplicate check /
  // creation even starts, same fail-fast shape as consent enforcement.
  if (acquisitionSource === 'Referral' && !referrerLeadId && !referrerMobile) {
    throw new ApiError(400, 'A referrer (existing lead or mobile number) is required when Source is Referral');
  }

  const duplicateCheck = await checkAndLogDuplicate(
    { name, email, phone, city, dob, parentMobile, altPhone, altEmail },
    'manual'
  );
  if (duplicateCheck.tier === 'hard') {
    return ok(res, { lead: duplicateCheck.matches[0].lead, created: false });
  }

  // A counselor manually adding a lead (e.g. from a phone call) assigns it to themselves —
  // only a role with both canSeeAll and canOwnLeads (Owner_Board/Head_Sales_Center) gets
  // to pick a different counselor, matching the reassignment rule below. A role that
  // can't own leads (Agent, Partner, Digital_TTL — 15_BLUEPRINT_ALERTS_ROLES.md) always
  // creates an unassigned lead regardless of what's in the request body, so it surfaces
  // the same way an unowned lead always has (ALT-09 / duty-counselor pickup).
  const resolvedAssignedTo =
    req.user.canSeeAll && req.user.canOwnLeads
      ? assignedTo || null
      : req.user.canOwnLeads
        ? req.user.id
        : null;

  // Chunk 15 — stamp HRDA/Apostille from the target country at creation time, same
  // resolution updateLead uses whenever the country changes later.
  const { hrdaRequired, apostilleRequired } = await resolveCountryProcess(targetCountry1);

  const lead = await Lead.create({
    name,
    email,
    phone,
    normalizedPhone: normalizePhone(phone),
    assignedTo: resolvedAssignedTo,
    createdBy: req.user.id,
    source: 'manual',
    acquisitionSource,
    sourceDetail,
    campaignEvent,
    status: 'NEW',
    dob,
    gender,
    altPhone,
    altEmail,
    city,
    areaSociety,
    state,
    hrdaRequired,
    apostilleRequired,
    highestQualification,
    qualificationSpecialization,
    passingYear,
    tenthMarks,
    tenthBoard,
    tenthPassingYear,
    twelfthMarks,
    twelfthBoard,
    twelfthPassingYear,
    diplomaAfterLevel,
    diplomaMarks,
    diplomaBoard,
    diplomaPassingYear,
    bachelorsAfterLevel,
    bachelorsMarks,
    bachelorsBoard,
    bachelorsPassingYear,
    mastersMarks,
    mastersBoard,
    mastersPassingYear,
    phdMarks,
    phdBoard,
    phdPassingYear,
    targetCountry1,
    additionalTargetCountries,
    targetIntake,
    targetCourseLevel,
    targetField,
    budgetRange,
    parentName,
    parentMobile,
    parentEmail,
    priority,
    nextAction,
    nextFollowUpDate,
    consentDataProcessing,
    consentMarketing,
    consentShareUniversity,
    consentChannel: 'manual',
    privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
    consentCapturedAt: new Date(),
    updatedBy: req.user.id,
    ...duplicateFieldsFromResult(duplicateCheck),
  });
  await linkDuplicateLog(duplicateCheck.logId, lead._id);
  await provisionStudentForLead(lead);

  // Chunk 25 — "create the referral row, and link it back via Source_Detail" per the
  // blueprint's own intake rule text. Guard above already ensured one of these two is
  // present whenever acquisitionSource is Referral.
  if (acquisitionSource === 'Referral') {
    let referrerName = '';
    let referrerStatus = '';
    if (referrerLeadId) {
      const referrerLead = await Lead.findOne({ _id: referrerLeadId, deletedAt: null });
      if (!referrerLead) throw new ApiError(404, 'Referrer lead not found');
      referrerName = referrerLead.name;
      referrerStatus = referrerLead.status;
    }
    await Referral.create({
      referrerLead: referrerLeadId || null,
      referrerName,
      referrerMobile: referrerMobile || '',
      referrerStatus,
      newLead: lead._id,
    });
    if (!sourceDetail?.trim() && referrerName) {
      lead.sourceDetail = `Referred by ${referrerName}`;
      await lead.save();
    }
  }

  // Chunk 16 — generates the Pending requirement-instance checklist (general docs +
  // whatever the target country needs) right alongside the HRDA/Apostille stamping
  // above, so a counsellor sees the real checklist from the moment the lead exists.
  if (targetCountry1) await syncDocumentRequirements(lead);

  if (notes) {
    await FollowUp.create({
      lead: lead._id,
      counselor: req.user.id,
      type: 'note',
      notes,
    });
    // Every other path into FollowUp (createFollowUp below) writes a matching
    // ActivityLog entry — this inline one at creation time was silently skipping it.
    await ActivityLog.create({
      entityType: 'Lead',
      entityId: lead._id,
      action: 'followup_logged',
      activityType: 'Note',
      performedBy: req.user.id,
      subject: notes.length > 80 ? `${notes.slice(0, 80)}…` : notes,
      stageAtTime: 'NEW',
      meta: { type: 'note' },
    });
  }

  await ActivityLog.create({
    entityType: 'Lead',
    entityId: lead._id,
    action: 'created',
    activityType: 'Created',
    performedBy: req.user.id,
    channel: 'manual',
    stageAtTime: 'NEW',
    meta: { source: 'manual' },
  });

  if (resolvedAssignedTo) {
    notifyCounselor(resolvedAssignedTo, {
      type: 'Assignment',
      title: 'New lead assigned',
      body: `${lead.name} (${lead.leadCode}) was assigned to you`,
      entityId: lead._id,
    }).catch((err) => console.error('[notifications] assignment notification failed:', err));
  }

  // Chunk 24 — "intake" is one of the blueprint's own 4 recalculation triggers.
  // Fire-and-forget: a scoring failure must never break lead creation itself.
  recalculateAndSaveLeadScore(lead._id).catch((err) => console.error('[scoring] recalculation failed:', err));

  return ok(res, { lead, created: true }, 201);
}

export async function updateLead(req, res, next) {
  // A role without canOwnLeads (Agent, Partner, Digital_TTL) cannot edit a lead
  // directly, even one they created — a correction goes through a LeadEditRequest
  // ticket instead (addendum, 2026-07-30). Checked before the lookup so the rejection
  // reason is explicit rather than an incidental 404 from scopeToRoleOrChurnedTrainee
  // never matching their leads.
  if (!req.user.canOwnLeads) {
    return next(new ApiError(403, 'You cannot edit this lead directly — submit an edit request instead'));
  }
  const lead = await Lead.findOne(scopeToRoleOrChurnedTrainee(req, { _id: req.params.id }));
  if (!lead) return next(new ApiError(404, 'Lead not found'));

  const {
    status, lostReason, assignedTo, nextFollowUpDate, nextAction, acquisitionSource,
    city, areaSociety, state, dob, gender,
    highestQualification, qualificationSpecialization, passingYear,
    tenthMarks, tenthBoard, tenthPassingYear,
    twelfthMarks, twelfthBoard, twelfthPassingYear,
    diplomaAfterLevel, diplomaMarks, diplomaBoard, diplomaPassingYear,
    bachelorsAfterLevel, bachelorsMarks, bachelorsBoard, bachelorsPassingYear,
    mastersMarks, mastersBoard, mastersPassingYear,
    phdMarks, phdBoard, phdPassingYear,
    targetCountry1, additionalTargetCountries, targetIntake, targetCourseLevel, targetField, budgetRange,
    parentName, parentMobile, parentEmail, priority,
    hrdaRequired, apostilleRequired,
    shortlistSaved, depositDate, visaFormSubmitted, financialsSubmitted,
    visaDate, visaStatus, travelPlanConfirmed, housingPlanConfirmed, forexPlanConfirmed,
    enrolledUniversity, enrolledCourse, enrolledCountry,
  } = req.body;

  // Reassignment requires both canSeeAll and canOwnLeads (Owner_Board/Head_Sales_Center
  // only) per 01_PROJECT_OVERVIEW.md's role definitions.
  if (assignedTo !== undefined && !(req.user.canSeeAll && req.user.canOwnLeads)) {
    return next(new ApiError(403, 'Only an Owner/Head of Sales can reassign a lead'));
  }

  const changes = {};
  // Human-readable audit trail, built alongside the raw `changes` used for the actual
  // write — an ActivityLog entry should stay readable on its own, not require a live
  // join back to Counselor every time it's displayed (and IDs are meaningless to a reader).
  const meta = {};
  let justUnchurned = false;
  const originalStatus = lead.status;

  if (lostReason !== undefined) {
    changes.lostReason = lostReason;
    meta.lostReason = lostReason;
  }
  // Was create-only until now — a lead created before this field existed (or without
  // it, e.g. earlier test/seed data) had no way to ever get it filled in.
  if (acquisitionSource !== undefined) {
    changes.acquisitionSource = acquisitionSource;
    meta.acquisitionSource = acquisitionSource;
  }
  // Gate-support fields (Chunk 9) — no dedicated workflow UI yet for most of these, so
  // they're accepted here directly; each just needs to become true/set for the
  // corresponding stage's exit condition to be satisfiable at all.
  if (shortlistSaved !== undefined) changes.shortlistSaved = shortlistSaved;
  if (depositDate !== undefined) changes.depositDate = depositDate;
  if (visaFormSubmitted !== undefined) changes.visaFormSubmitted = visaFormSubmitted;
  if (financialsSubmitted !== undefined) changes.financialsSubmitted = financialsSubmitted;
  if (visaDate !== undefined) changes.visaDate = visaDate;
  if (visaStatus !== undefined) changes.visaStatus = visaStatus;
  if (travelPlanConfirmed !== undefined) changes.travelPlanConfirmed = travelPlanConfirmed;
  if (housingPlanConfirmed !== undefined) changes.housingPlanConfirmed = housingPlanConfirmed;
  if (forexPlanConfirmed !== undefined) changes.forexPlanConfirmed = forexPlanConfirmed;
  if (enrolledUniversity !== undefined) changes.enrolledUniversity = enrolledUniversity;
  if (enrolledCourse !== undefined) changes.enrolledCourse = enrolledCourse;
  if (enrolledCountry !== undefined) changes.enrolledCountry = enrolledCountry;
  if (nextAction !== undefined) changes.nextAction = nextAction;
  // Profile fields — same reasoning as nextAction above: filling these in over the
  // CONTACTED/PROFILED conversation is what satisfies those stages' own exit gates, so
  // they must be editable post-creation (Chunk 9), not just at intake.
  if (city !== undefined) changes.city = city;
  if (areaSociety !== undefined) changes.areaSociety = areaSociety;
  if (state !== undefined) changes.state = state;
  if (dob !== undefined) changes.dob = dob;
  if (gender !== undefined) changes.gender = gender;
  if (highestQualification !== undefined) changes.highestQualification = highestQualification;
  if (qualificationSpecialization !== undefined) changes.qualificationSpecialization = qualificationSpecialization;
  if (passingYear !== undefined) changes.passingYear = passingYear;
  // Education-level cascade (10th -> 12th -> Diploma -> Bachelor's -> Master's -> PhD).
  if (tenthMarks !== undefined) changes.tenthMarks = tenthMarks;
  if (tenthBoard !== undefined) changes.tenthBoard = tenthBoard;
  if (tenthPassingYear !== undefined) changes.tenthPassingYear = tenthPassingYear;
  if (twelfthMarks !== undefined) changes.twelfthMarks = twelfthMarks;
  if (twelfthBoard !== undefined) changes.twelfthBoard = twelfthBoard;
  if (twelfthPassingYear !== undefined) changes.twelfthPassingYear = twelfthPassingYear;
  if (diplomaAfterLevel !== undefined) changes.diplomaAfterLevel = diplomaAfterLevel;
  if (diplomaMarks !== undefined) changes.diplomaMarks = diplomaMarks;
  if (diplomaBoard !== undefined) changes.diplomaBoard = diplomaBoard;
  if (diplomaPassingYear !== undefined) changes.diplomaPassingYear = diplomaPassingYear;
  if (bachelorsAfterLevel !== undefined) changes.bachelorsAfterLevel = bachelorsAfterLevel;
  if (bachelorsMarks !== undefined) changes.bachelorsMarks = bachelorsMarks;
  if (bachelorsBoard !== undefined) changes.bachelorsBoard = bachelorsBoard;
  if (bachelorsPassingYear !== undefined) changes.bachelorsPassingYear = bachelorsPassingYear;
  if (mastersMarks !== undefined) changes.mastersMarks = mastersMarks;
  if (mastersBoard !== undefined) changes.mastersBoard = mastersBoard;
  if (mastersPassingYear !== undefined) changes.mastersPassingYear = mastersPassingYear;
  if (phdMarks !== undefined) changes.phdMarks = phdMarks;
  if (phdBoard !== undefined) changes.phdBoard = phdBoard;
  if (phdPassingYear !== undefined) changes.phdPassingYear = phdPassingYear;
  if (targetCountry1 !== undefined) changes.targetCountry1 = targetCountry1;
  if (additionalTargetCountries !== undefined) changes.additionalTargetCountries = additionalTargetCountries;

  // Chunk 15 — re-derive HRDA/Apostille whenever Target_Country_1 actually changes (not
  // on every save, only a real change from the lead's current value). An explicit
  // hrdaRequired/apostilleRequired later in this same request (the Q6/Q9 manual
  // counsellor toggle) still wins over this auto-derivation — see the two `if` blocks
  // right below it.
  let countryChangeLog = null;
  if (targetCountry1 !== undefined && targetCountry1 !== lead.targetCountry1) {
    const resolved = await resolveCountryProcess(targetCountry1);
    changes.hrdaRequired = resolved.hrdaRequired;
    changes.apostilleRequired = resolved.apostilleRequired;
    countryChangeLog = {
      from: lead.targetCountry1 || '(none)',
      to: targetCountry1 || '(none)',
      hrdaRequired: resolved.hrdaRequired,
      apostilleRequired: resolved.apostilleRequired,
      supported: !!resolved.countryProcess,
    };
  }
  if (hrdaRequired !== undefined) changes.hrdaRequired = hrdaRequired;
  if (apostilleRequired !== undefined) changes.apostilleRequired = apostilleRequired;
  if (targetIntake !== undefined) changes.targetIntake = targetIntake;
  if (targetCourseLevel !== undefined) changes.targetCourseLevel = targetCourseLevel;
  if (targetField !== undefined) changes.targetField = targetField;
  if (budgetRange !== undefined) changes.budgetRange = budgetRange;
  if (parentName !== undefined) changes.parentName = parentName;
  if (parentMobile !== undefined) changes.parentMobile = parentMobile;
  if (parentEmail !== undefined) changes.parentEmail = parentEmail;
  if (priority !== undefined) changes.priority = priority;
  const previousAssignedTo = String(lead.assignedTo || '');
  if (assignedTo !== undefined) {
    changes.assignedTo = assignedTo;
    // Reassignment resets the churn counter but does NOT un-churn on its own — only
    // forward progress does that (product decision, 06_PROGRESS_TRACKER.md).
    changes.callCountSinceLastProgress = 0;
    if (assignedTo) {
      const assignedCounselor = await Counselor.findById(assignedTo).select('name');
      meta.assignedTo = assignedCounselor?.name || 'Unknown counselor';
    } else {
      meta.assignedTo = 'Unassigned';
    }
  }
  if (nextFollowUpDate !== undefined) {
    changes.nextFollowUpDate = nextFollowUpDate;
    meta.nextFollowUpDate = nextFollowUpDate;
  }

  // Apply every non-status change to the in-memory document *before* evaluating the
  // gate below — so a request that sets, say, nextAction and advances the stage in the
  // same call is judged on the prospective state, not the stale pre-update one. Only
  // status/previousStage/stageEnteredAt are deliberately withheld until the gate clears.
  Object.assign(lead, changes);

  if (status !== undefined && status !== originalStatus) {
    // The ONE centralized transition check (13_BLUEPRINT_PIPELINE_GATES.md) — every
    // path that can change a lead's stage must go through this, never assign
    // lead.status directly. Structured failures, not a string, so the UI can render a
    // checklist.
    const gateResult = await evaluateTransition(lead, status, { lostReason, actorCanSeeAll: req.user.canSeeAll });
    if (!gateResult.allowed) {
      // A permission-type failure (manager-only reopen) is a 403 like the assignedTo
      // check above, not a generic 400 — the other gate reasons (missing fields/docs,
      // disallowed transition) are the app's own business-rule validation, so 400.
      const isPermissionFailure = gateResult.failures.some((f) => f.type === 'permission');
      return next(
        new ApiError(isPermissionFailure ? 403 : 400, `Cannot move to ${status}`, { failures: gateResult.failures })
      );
    }

    lead.status = status;
    lead.previousStage = originalStatus;
    lead.stageEnteredAt = new Date();
    meta.status = status;

    // Forward pipeline progress is "a practice call succeeded" for a churned lead
    // (product decision, 06_PROGRESS_TRACKER.md) — resets the counter and un-churns.
    const oldRank = LeadPipelineOrder[originalStatus];
    const newRank = LeadPipelineOrder[status];
    if (oldRank !== undefined && newRank !== undefined && newRank > oldRank) {
      lead.callCountSinceLastProgress = 0;
      if (lead.isChurned) {
        lead.isChurned = false;
        justUnchurned = true;
      }
    }
  }

  lead.updatedBy = req.user.id;
  await lead.save();

  if (assignedTo !== undefined && assignedTo && String(assignedTo) !== previousAssignedTo) {
    notifyCounselor(assignedTo, {
      type: 'Assignment',
      title: 'Lead assigned to you',
      body: `${lead.name} (${lead.leadCode}) was assigned to you`,
      entityId: lead._id,
    }).catch((err) => console.error('[notifications] assignment notification failed:', err));
  }

  // 11_BLUEPRINT_DATA_MODEL.md's taxonomy has dedicated types for a stage move, a
  // Lost decision, and a reopen — a plain field edit (no status change this request)
  // has no dedicated type in the doc, so it falls back to Note as the honest catch-all
  // rather than inventing an enum value the blueprint doesn't define.
  let activityType = 'Note';
  let action = 'updated';
  let subject = null;
  let outcome = null;
  if (status !== undefined && status !== originalStatus) {
    if (status === 'LOST') {
      activityType = 'Lost';
      action = 'lost';
      subject = 'Marked Lost';
      outcome = lead.lostReason;
    } else if (originalStatus === 'LOST' && status === 'NEW') {
      activityType = 'Reopen';
      action = 'reopened';
      subject = 'Reopened from Lost';
    } else {
      activityType = 'StageChange';
      subject = `${originalStatus} → ${status}`;
      outcome = status;
    }
  }

  await ActivityLog.create({
    entityType: 'Lead',
    entityId: lead._id,
    action,
    activityType,
    performedBy: req.user.id,
    channel: null,
    subject,
    outcome,
    nextActionSet: nextAction ?? null,
    nextActionDateSet: nextFollowUpDate ?? null,
    stageAtTime: lead.status,
    meta,
  });

  if (justUnchurned) {
    await ActivityLog.create({
      entityType: 'Lead',
      entityId: lead._id,
      action: 'unchurned',
      activityType: 'Note',
      performedBy: req.user.id,
      subject: 'Un-churned — returned to active pipeline',
      stageAtTime: lead.status,
      meta: { status },
    });
  }

  if (countryChangeLog) {
    // Chunk 16 — the reconciliation Chunk 15 deferred: regenerate the requirement
    // checklist for the new country and mark whatever no longer applies NotRequired
    // (Verified/Waived rows are always left untouched by the sync itself).
    const syncResult = await syncDocumentRequirements(lead);
    await ActivityLog.create({
      entityType: 'Lead',
      entityId: lead._id,
      action: 'country_process_applied',
      activityType: 'Note',
      performedBy: req.user.id,
      subject: `Target country: ${countryChangeLog.from} → ${countryChangeLog.to}`,
      outcome: countryChangeLog.supported ? null : 'No country-specific process configured — general documents only',
      stageAtTime: lead.status,
      meta: { ...countryChangeLog, ...syncResult },
    });
  }

  // Match getLead's populate — without this, any PATCH response (not just ones that
  // touch assignedTo) silently degrades the panel's Assigned To / merged-into display
  // back to unpopulated ObjectIds once the client swaps its lead state for this one.
  await lead.populate('assignedTo', 'name email');
  await lead.populate('duplicateOfLeadId', 'name leadCode');

  // Chunk 24 — "stage change" (and any profile-field edit — budget/country/etc. all
  // feed the score too) is one of the blueprint's own 4 recalculation triggers.
  recalculateAndSaveLeadScore(lead._id).catch((err) => console.error('[scoring] recalculation failed:', err));

  return ok(res, { lead });
}

export async function deleteLead(req, res, next) {
  if (!req.user.canEditConfig) return next(new ApiError(403, 'Not authorized for this resource'));
  const lead = await Lead.findOne({ _id: req.params.id, deletedAt: null });
  if (!lead) return next(new ApiError(404, 'Lead not found'));

  lead.deletedAt = new Date();
  await lead.save();
  await ActivityLog.create({
    entityType: 'Lead',
    entityId: lead._id,
    action: 'soft_deleted',
    activityType: 'Note',
    performedBy: req.user.id,
    subject: 'Deleted',
    stageAtTime: lead.status,
  });
  return ok(res, { lead });
}

export async function listFollowUps(req, res, next) {
  const lead = await Lead.findOne(scopeToRoleOrChurnedTrainee(req, { _id: req.params.id }));
  if (!lead) return next(new ApiError(404, 'Lead not found'));

  const followUps = await FollowUp.find({ lead: lead._id })
    .sort({ createdAt: -1 })
    .populate('counselor', 'name email');
  return ok(res, { followUps });
}

export async function createFollowUp(req, res, next) {
  if (!req.user.canOwnLeads) {
    return next(new ApiError(403, 'You cannot log follow-ups directly'));
  }
  const lead = await Lead.findOne(scopeToRoleOrChurnedTrainee(req, { _id: req.params.id }));
  if (!lead) return next(new ApiError(404, 'Lead not found'));

  const { type, notes, nextFollowUpDate } = req.body;
  const followUp = await FollowUp.create({
    lead: lead._id,
    counselor: req.user.id,
    type,
    notes,
    nextFollowUpDate: nextFollowUpDate ?? null,
  });

  let leadChanged = false;
  if (nextFollowUpDate !== undefined) {
    lead.nextFollowUpDate = nextFollowUpDate;
    lead.updatedBy = req.user.id;
    leadChanged = true;
  }

  // Churn counter (02_ARCHITECTURE.md, adapted to count logged calls rather than
  // CallLog entries — CallLog only exists once the deferred Exotel integration is
  // built; see 06_PROGRESS_TRACKER.md). Only while active and not already churned.
  let justChurned = false;
  if (type === 'call' && !lead.isChurned) {
    lead.callCountSinceLastProgress += 1;
    leadChanged = true;
    // ENROLLED/ALUMNI/LOST/MERGED are all terminal-or-resolved under the 16-stage
    // pipeline (Chunk 9) — none of them are "stuck", so none should churn.
    const isActiveStatus = !['ENROLLED', 'ALUMNI', 'LOST', 'MERGED'].includes(lead.status);
    if (isActiveStatus && lead.callCountSinceLastProgress >= 10) {
      lead.isChurned = true;
      justChurned = true;
    }
  }

  if (leadChanged) await lead.save();

  // FollowUp.type maps directly onto the blueprint's own taxonomy for these four —
  // no guessing needed.
  const FOLLOWUP_ACTIVITY_TYPES = { call: 'Call', email: 'Email', meeting: 'Meeting', note: 'Note' };

  await ActivityLog.create({
    entityType: 'Lead',
    entityId: lead._id,
    action: 'followup_logged',
    activityType: FOLLOWUP_ACTIVITY_TYPES[type] || 'Note',
    performedBy: req.user.id,
    subject: notes ? (notes.length > 80 ? `${notes.slice(0, 80)}…` : notes) : null,
    nextActionDateSet: nextFollowUpDate ?? null,
    stageAtTime: lead.status,
    meta: { type },
  });

  if (justChurned) {
    // "Stuck" is one of the blueprint's own named alert conditions
    // (17_BLUEPRINT_REFERENCE_DATA.md) — this is exactly that, just detected locally
    // rather than by the future alert engine (Chunk 20).
    await ActivityLog.create({
      entityType: 'Lead',
      entityId: lead._id,
      action: 'churned',
      activityType: 'Alert',
      performedBy: req.user.id,
      subject: 'No progress after 10 calls — moved to practice pool',
      stageAtTime: lead.status,
      meta: { callCount: lead.callCountSinceLastProgress },
    });
  }

  // Chunk 24 — "activity" is one of the blueprint's own 4 recalculation triggers.
  recalculateAndSaveLeadScore(lead._id).catch((err) => console.error('[scoring] recalculation failed:', err));

  return ok(res, { followUp }, 201);
}

// canSeeAll OR trainee-only shared practice pool — churned leads never appear in the
// regular listLeads/getLeadStats views (see the isChurned exclusion above).
export async function getChurnedLeads(req, res, next) {
  if (!req.user.canSeeAll && !req.user.isTrainee) {
    return next(new ApiError(403, 'Not authorized for this resource'));
  }

  const { page = 1, limit = 25 } = req.query;
  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(100, Math.max(1, Number(limit)));
  const query = { isChurned: true, deletedAt: null };

  const [leads, total] = await Promise.all([
    Lead.find(query)
      .sort({ updatedAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate('assignedTo', 'name email'),
    Lead.countDocuments(query),
  ]);

  return ok(res, { leads, total, page: pageNum, limit: limitNum });
}

// Chunk 19 — "Counselor Workspace": every non-terminal, non-churned lead assigned to
// the caller, with the two per-lead computed indicators the spec asks for. Deliberately
// scoped by assignedTo directly (not scopeToRole/canSeeAll) — this is inherently a "my
// own queue" view, not an org-wide one, even for a canSeeAll role.
// ENROLLED/ALUMNI/LOST/MERGED are the terminal-or-resolved statuses (same list used by
// the churn check in createFollowUp and the deactivation guard in counselorController.js)
// — nothing actionable remains on those, so they don't belong in a "today's work" view.
const WORKSPACE_EXCLUDED_STATUSES = ['ENROLLED', 'ALUMNI', 'LOST', 'MERGED'];

export async function getWorkspace(req, res) {
  const leads = await Lead.find({
    assignedTo: req.user.id,
    deletedAt: null,
    isChurned: { $ne: true },
    status: { $nin: WORKSPACE_EXCLUDED_STATUSES },
  }).sort({ createdAt: -1 });

  // One batched query for "has this lead ever had a follow-up logged", same pattern as
  // listLeads' unattended=true filter — avoids an N-query loop for what's otherwise a
  // per-lead check.
  const leadIds = leads.map((lead) => lead._id);
  const attendedLeadIds = new Set((await FollowUp.distinct('lead', { lead: { $in: leadIds } })).map(String));

  // getExitReadiness does its own DB reads per lead (current PipelineStage, required
  // docs/attestations) — fine run in parallel across a single counselor's own queue
  // (bounded, personal-scale), the same way it's already used for a single lead in
  // updateLead's gate evaluation and the migration script's missing-stage-data report.
  const withIndicators = await Promise.all(
    leads.map(async (lead) => {
      const gateReadiness = await getExitReadiness(lead);
      return {
        ...lead.toObject(),
        unattended: !attendedLeadIds.has(String(lead._id)),
        gateReadiness,
      };
    })
  );

  return ok(res, { leads: withIndicators });
}
