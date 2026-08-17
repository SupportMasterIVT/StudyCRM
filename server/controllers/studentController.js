import bcrypt from 'bcryptjs';
import Student from '../models/Student.js';
import Lead, { LeadPipelineOrder } from '../models/Lead.js';
import Application from '../models/Application.js';
import LeadDocument from '../models/LeadDocument.js';
import ActivityLog from '../models/ActivityLog.js';
import { getAdmissionChecklist } from '../services/admissionChecklist.js';
import { isCloudinaryConfigured, uploadBufferToCloudinary } from '../config/cloudinary.js';
import { resourceTypeFor, buildFilename, fileExtension } from '../utils/cloudinaryFile.js';
import { recalculateAndSaveLeadScore } from '../services/scoringEngine.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';

const CLOUDINARY_FOLDER = 'studyatw-crm/lead-documents';

// Chunk 32 — plain-language labels for Application.status's 11-value blueprint
// workflow, same principle as STUDENT_STAGE_LABELS below: internal workflow codes
// (e.g. 'cas_i20_coe_issued') are never surfaced to a student verbatim.
const STUDENT_APPLICATION_STATUS_LABELS = {
  not_started: 'Not Started',
  draft: 'Preparing Application',
  submitted: 'Application Submitted',
  under_review: 'Under Review',
  offer_conditional: 'Conditional Offer Received',
  offer_unconditional: 'Offer Received',
  accepted: 'Offer Accepted',
  deposit_paid: 'Deposit Paid',
  cas_i20_coe_issued: 'Visa Document Issued',
  rejected: 'Not Successful',
  withdrawn: 'Withdrawn',
};

// Chunk 32 — the ActivityLog types safe to show a student verbatim: purely factual,
// structural events with no free-text field. Call/WhatsApp/Email/Meeting/Note entries
// carry a counselor's actual interaction notes as their `subject` (see
// leadController.createFollowUp) — not appropriate to surface to the student they're
// about. Admin/internal-workflow types (Merge, Alert, EditRequested/Approved/Rejected,
// Lost, Reopen) are excluded outright.
const STUDENT_SAFE_ACTIVITY_TYPES = ['StageChange', 'DocVerified'];

// Chunk 32 — stageGate.js's requiredFieldsToExit keys (VALID_REQUIRED_FIELD_KEYS in
// configValidators.js) leaking straight into a student's Pending Items list read as
// raw internal field names ("assignedTo", "nextAction") — meaningless and, worse,
// unfixable by the student since those are counselor bookkeeping, not their data.
// Excluded outright rather than relabeled: nothing a student could do about them.
const STUDENT_HIDDEN_PENDING_FIELDS = new Set(['assignedTo', 'nextAction', 'lostReason', 'duplicateOfLeadId']);

// The rest get a plain-language label instead of the raw field/flag name. Fields also
// in EDITABLE_PROFILE_FIELDS below are ones the student can actually go fix themselves.
const STUDENT_PENDING_FIELD_LABELS = {
  targetCountry1: 'Target country (in your profile)',
  targetCourseLevel: 'Target course level (in your profile)',
  highestQualification: 'Highest qualification (in your profile)',
  passingYear: 'Passing year (in your profile)',
  budgetRange: 'Budget range (in your profile)',
  targetIntake: 'Target intake (in your profile)',
  shortlist: 'University shortlist',
  depositProof: 'Deposit proof',
  visaForm: 'Visa application form',
  financials: 'Financial documents',
  visaReceipt: 'Visa receipt',
  visaResult: 'Visa result',
  travelPlan: 'Travel plan',
  housingPlan: 'Housing plan',
  forexPlan: 'Forex plan',
  enrollmentConfirmation: 'Enrollment confirmation',
  submittedApplication: 'Submitted application',
  offerOnFile: 'Offer on file',
};

// Chunk 31 — the exact set of Lead fields a student may view/edit about themselves.
// Deliberately excludes email (login-identity protection — see updateMyProfileSchema's
// .strict()), and every pipeline/ownership/scoring/duplicate/application field, which
// stay server-owned.
const EDITABLE_PROFILE_FIELDS = [
  'name', 'dob', 'gender',
  'phone', 'altPhone', 'altEmail',
  'city', 'areaSociety', 'state',
  'highestQualification', 'qualificationSpecialization', 'passingYear',
  'tenthMarks', 'tenthBoard', 'tenthPassingYear',
  'twelfthMarks', 'twelfthBoard', 'twelfthPassingYear',
  'diplomaAfterLevel', 'diplomaMarks', 'diplomaBoard', 'diplomaPassingYear',
  'bachelorsAfterLevel', 'bachelorsMarks', 'bachelorsBoard', 'bachelorsPassingYear',
  'mastersMarks', 'mastersBoard', 'mastersPassingYear',
  'phdMarks', 'phdBoard', 'phdPassingYear',
  'targetCountry1', 'additionalTargetCountries', 'targetIntake', 'targetCourseLevel', 'targetField', 'budgetRange',
  'parentName', 'parentMobile', 'parentEmail',
];

async function requireOwnLead(req, next) {
  const student = await Student.findById(req.user.id);
  if (!student?.lead) {
    next(new ApiError(404, 'No linked lead found for this account'));
    return null;
  }
  const lead = await Lead.findById(student.lead);
  if (!lead || lead.deletedAt) {
    next(new ApiError(404, 'No linked lead found for this account'));
    return null;
  }
  return lead;
}

// Plain-language stage badge shown on the student portal — internal 16-stage pipeline
// codes are never surfaced to a student, only these phrases.
const STUDENT_STAGE_LABELS = {
  NEW: 'Getting Started',
  CONTACTED: 'Getting Started',
  PROFILED: 'Getting Started',
  DOCS_COLLECT: 'Building Your Profile',
  SHORTLIST: 'Building Your Profile',
  APPLICATION: 'Application Submitted',
  OFFER: 'Offer Received',
  ACCEPT_DEPOSIT: 'Offer Received',
  VISA_PREP: 'Visa in Progress',
  VISA_FILED: 'Visa in Progress',
  VISA_RESULT: 'Visa in Progress',
  PRE_DEPARTURE: 'Ready to Travel',
  ENROLLED: 'Enrolled',
  ALUMNI: 'Enrolled',
  LOST: 'On Hold',
  MERGED: 'Getting Started',
};

// The 6 plain-language milestones for the Application Progress stepper, each anchored
// to the internal pipeline rank (LeadPipelineOrder) it becomes "reached" at — derived
// from the one real pipeline order rather than a second hardcoded status list, same
// principle as admissionChecklist.js's canAdvance.
const PROGRESS_MILESTONES = [
  { name: 'Profile Complete', reachedAt: LeadPipelineOrder.PROFILED },
  { name: 'Documents Submitted', reachedAt: LeadPipelineOrder.DOCS_COLLECT },
  { name: 'University Application', reachedAt: LeadPipelineOrder.APPLICATION },
  { name: 'Offer Received', reachedAt: LeadPipelineOrder.OFFER },
  { name: 'Visa', reachedAt: LeadPipelineOrder.VISA_PREP },
  { name: 'Ready to Travel', reachedAt: LeadPipelineOrder.PRE_DEPARTURE },
];

function buildProgressSteps(currentRank) {
  return PROGRESS_MILESTONES.map((m) => {
    let status = 'upcoming';
    if (currentRank > m.reachedAt) status = 'complete';
    else if (currentRank === m.reachedAt) status = 'current';
    return { name: m.name, status };
  });
}

// Student-safe view of getAdmissionChecklist's blockingReasons — same gate evaluation
// as every other checklist/gate consumer, just relabeled into plain language instead
// of internal field/document names.
function buildPendingItems(blockingReasons) {
  return blockingReasons
    .filter((reason) => reason.type !== 'field' || !STUDENT_HIDDEN_PENDING_FIELDS.has(reason.item))
    .map((reason) => ({
      label: reason.type === 'field' ? (STUDENT_PENDING_FIELD_LABELS[reason.item] || reason.item) : reason.item,
      status: reason.status || 'Pending',
    }));
}

export async function getMyDashboard(req, res) {
  const student = await Student.findById(req.user.id).populate('lead');
  const lead = student?.lead;

  if (!lead) {
    return ok(res, { hasLead: false });
  }

  const currentRank = LeadPipelineOrder[lead.status] ?? 0;
  const checklist = await getAdmissionChecklist(lead);

  return ok(res, {
    hasLead: true,
    studentName: student.name,
    stageBadge: STUDENT_STAGE_LABELS[lead.status] || 'Getting Started',
    progressSteps: buildProgressSteps(currentRank),
    pendingItems: buildPendingItems(checklist.blockingReasons),
    // Chunk 32 — the real per-country named checklist (admissionChecklist.js), already
    // computed above for pendingItems but previously discarded rather than shown. Step
    // names/notes come straight from CountryProcess seed data (e.g. "University
    // shortlist", "Offer / CAS") — already student-appropriate, no relabeling needed.
    admissionSteps: checklist.steps,
    docsPending: checklist.docsPending,
    hrdaPending: checklist.hrdaPending,
    apostillePending: checklist.apostillePending,
    testScoreReady: checklist.testScoreReady,
  });
}

// Chunk 30a — admin Student Management. No deletedAt filter (nothing in this chunk
// sets it) and deliberately no isActive filter either, so a deactivated account stays
// visible with a status badge instead of vanishing from the list.
export async function listStudents(req, res) {
  const students = await Student.find({})
    .select('-passwordHash')
    .populate('lead', 'name leadCode status')
    .sort({ createdAt: -1 });
  return ok(res, { students });
}

// Deactivate/reactivate only — mirrors counselorController.updateCounselor's isActive
// toggle shape. deletedAt is never touched here (reserved for true removal, unused by
// any route today); studentLogin already blocks on isActive alone.
export async function updateStudentStatus(req, res, next) {
  const student = await Student.findById(req.params.id);
  if (!student) return next(new ApiError(404, 'Student not found'));
  student.isActive = req.body.isActive;
  await student.save();
  return ok(res, { student: { ...student.toObject(), passwordHash: undefined } });
}

// Chunk 31 — read-only view of the editable subset, plus the three consent flags
// (consentDataProcessing shown for display only — see updateMyConsent).
export async function getMyProfile(req, res, next) {
  const lead = await requireOwnLead(req, next);
  if (!lead) return;

  const profile = {};
  for (const field of EDITABLE_PROFILE_FIELDS) profile[field] = lead[field];

  return ok(res, {
    profile,
    consent: {
      consentDataProcessing: lead.consentDataProcessing,
      consentMarketing: lead.consentMarketing,
      consentShareUniversity: lead.consentShareUniversity,
    },
  });
}

// One combined ActivityLog write per request (same shape as leadController.updateLead's
// own plain-field-edit case) rather than one per field — a student filling in five
// academic-cascade fields in one save is one real event, not five.
export async function updateMyProfile(req, res, next) {
  const lead = await requireOwnLead(req, next);
  if (!lead) return;

  const changedFields = [];
  for (const [field, value] of Object.entries(req.body)) {
    if (!EDITABLE_PROFILE_FIELDS.includes(field)) continue;
    if (String(lead[field] ?? '') !== String(value ?? '')) changedFields.push(field);
    lead[field] = value;
  }
  await lead.save();

  if (changedFields.length > 0) {
    await ActivityLog.create({
      entityType: 'Lead',
      entityId: lead._id,
      action: 'updated',
      activityType: 'Note',
      channel: 'student_portal',
      subject: `Student updated profile: ${changedFields.join(', ')}`,
      stageAtTime: lead.status,
      meta: { updatedByStudent: req.user.id, changedFields },
    });
  }

  const profile = {};
  for (const field of EDITABLE_PROFILE_FIELDS) profile[field] = lead[field];
  return ok(res, { profile });
}

// "Consent history" = the immutable ActivityLog itself (Chunk 12), filtered to the
// ConsentChange marker updateMyConsent stamps into meta.kind — no second audit
// collection, same principle as reusing stageGate's own gate for admissionChecklist.
export async function getMyConsentHistory(req, res, next) {
  const lead = await requireOwnLead(req, next);
  if (!lead) return;

  const history = await ActivityLog.find({
    entityType: 'Lead',
    entityId: lead._id,
    'meta.kind': 'ConsentChange',
  })
    .sort({ createdAt: -1 })
    .select('subject meta createdAt');

  return ok(res, { history });
}

// consentDataProcessing is intentionally not accepted here (updateMyConsentSchema
// excludes it) — it gates lead/account validity elsewhere in the app, so withdrawing it
// isn't a self-service toggle in this chunk.
export async function updateMyConsent(req, res, next) {
  const lead = await requireOwnLead(req, next);
  if (!lead) return;

  const changes = [];
  for (const field of ['consentMarketing', 'consentShareUniversity']) {
    if (req.body[field] === undefined) continue;
    if (lead[field] !== req.body[field]) {
      changes.push({ field, from: lead[field], to: req.body[field] });
      lead[field] = req.body[field];
    }
  }
  await lead.save();

  if (changes.length > 0) {
    await ActivityLog.create({
      entityType: 'Lead',
      entityId: lead._id,
      action: 'consent_updated',
      activityType: 'Note',
      channel: 'student_portal',
      subject: changes.map((c) => `${c.field}: ${c.from} → ${c.to}`).join('; '),
      stageAtTime: lead.status,
      meta: { kind: 'ConsentChange', updatedByStudent: req.user.id, changes },
    });
  }

  return ok(res, {
    consent: {
      consentDataProcessing: lead.consentDataProcessing,
      consentMarketing: lead.consentMarketing,
      consentShareUniversity: lead.consentShareUniversity,
    },
  });
}

export async function changeMyPassword(req, res, next) {
  const student = await Student.findById(req.user.id);
  if (!student) return next(new ApiError(404, 'Student not found'));

  const matches = await bcrypt.compare(req.body.currentPassword, student.passwordHash);
  // 400, not 401 — the request is already authenticated (requireAuth passed); a wrong
  // current-password entry is a validation failure, not an invalid session. A 401 here
  // would trip apiClient's response interceptor into force-logging the student out.
  if (!matches) return next(new ApiError(400, 'Current password is incorrect'));

  student.passwordHash = await bcrypt.hash(req.body.newPassword, 10);
  await student.save();

  if (student.lead) {
    await ActivityLog.create({
      entityType: 'Lead',
      entityId: student.lead,
      action: 'password_changed',
      activityType: 'Note',
      channel: 'student_portal',
      subject: 'Student changed their portal password',
      meta: { updatedByStudent: student._id },
    });
  }

  return ok(res, { changed: true });
}

// Chunk 32 — read-only view of the student's own Application record(s). Mirrors
// ApplicationDetail.jsx's full field set minus `counselor` (an internal identity, not
// meaningful to the student) and `lead` (already scoped to their own, no need to
// re-send it back to them).
export async function getMyApplications(req, res, next) {
  const lead = await requireOwnLead(req, next);
  if (!lead) return;

  const applications = await Application.find({ lead: lead._id, deletedAt: null })
    .select('-counselor -lead -__v')
    .sort({ createdAt: -1 });

  const withLabels = applications.map((a) => ({
    ...a.toObject(),
    statusLabel: STUDENT_APPLICATION_STATUS_LABELS[a.status] || a.status,
  }));

  return ok(res, { applications: withLabels });
}

// Chunk 32 — read-only activity summary, restricted to STUDENT_SAFE_ACTIVITY_TYPES
// (see the comment on that constant for why the other 15 types are excluded).
// StageChange entries are additionally filtered to only the ones where the
// student-facing stage label actually changed — STUDENT_STAGE_LABELS collapses
// several internal stages onto the same phrase (e.g. NEW/CONTACTED/PROFILED all read
// "Getting Started"), so a raw internal-only substage move would otherwise show up as
// a confusing no-op "Getting Started → Getting Started" entry.
export async function getMyActivity(req, res, next) {
  const lead = await requireOwnLead(req, next);
  if (!lead) return;

  const entries = await ActivityLog.find({
    entityType: 'Lead',
    entityId: lead._id,
    activityType: { $in: STUDENT_SAFE_ACTIVITY_TYPES },
  })
    .sort({ createdAt: -1 })
    .select('activityType subject createdAt');

  const activity = entries
    .map((e) => {
      if (e.activityType === 'StageChange') {
        const [from, to] = (e.subject || '').split(' → ').map((s) => s.trim());
        const fromLabel = STUDENT_STAGE_LABELS[from] || from;
        const toLabel = STUDENT_STAGE_LABELS[to] || to;
        if (fromLabel === toLabel) return null;
        return { message: `Progress update: ${fromLabel} → ${toLabel}`, date: e.createdAt };
      }
      // DocVerified's subject is always the document's own name (leadDocumentController.js) —
      // a factual label, safe to show verbatim.
      return { message: `Document verified: ${e.subject}`, date: e.createdAt };
    })
    .filter(Boolean);

  return ok(res, { activity });
}

// Chunk 33 — read-only view of the student's own LeadDocument rows (their application
// documents — passport, transcripts, SOP, etc. — distinct from the shared Document
// brochure library, which has its own unrelated student-facing route). Every status
// is shown, including NotRequired/Waived, so the student sees the full accurate
// picture within their own scope, same as the employee Attachments view.
export async function getMyDocuments(req, res, next) {
  const lead = await requireOwnLead(req, next);
  if (!lead) return;

  const documents = await LeadDocument.find({ lead: lead._id, deletedAt: null }).sort({ createdAt: -1 });
  return ok(res, { documents });
}

// Chunk 33 — student-initiated upload. Deliberately mirrors
// leadDocumentController.uploadLeadDocument's exact mechanics (same Cloudinary
// folder/helpers, same leadDocumentId "fill an existing row" path for replacement
// uploads, same forced `status: 'Received'`) so a student upload behaves identically
// to a counselor one from the reviewing counselor's point of view — the only
// difference is who's allowed to trigger it and what they're allowed to touch.
//
// Ownership is enforced structurally, not by trusting the client: the lead is always
// the caller's own resolved lead (requireOwnLead), never a client-supplied id, and the
// leadDocumentId replacement path is scoped to `{ _id, lead: lead._id }` — a student
// cannot pass another lead's document id to overwrite its file.
//
// Students never set `status` themselves (no `status` field accepted here at all) —
// upload always lands at 'Received', identical to the employee upload path. Verify/
// Reject/Waive stay exclusively counselor-driven via the existing employee route; this
// is what makes "Rejection feedback" a real counselor judgment the student then reads,
// not a self-certifying loophole.
export async function uploadMyDocument(req, res, next) {
  if (!isCloudinaryConfigured()) {
    return next(new ApiError(500, 'Document storage is not configured (missing Cloudinary env vars)'));
  }
  if (!req.file) return next(new ApiError(400, 'A file is required'));

  const lead = await requireOwnLead(req, next);
  if (!lead) return;

  const { name, leadDocumentId } = req.body;

  const resourceType = resourceTypeFor(req.file.mimetype);
  const result = await uploadBufferToCloudinary(req.file.buffer, {
    folder: `${CLOUDINARY_FOLDER}/${lead._id}`,
    filename: buildFilename(req.file.originalname, resourceType),
    resourceType,
  });

  const fileFields = {
    fileUrl: result.secure_url,
    fileKey: result.public_id,
    fileFormat: result.format || fileExtension(req.file.originalname),
    status: 'Received',
  };

  let document;
  if (leadDocumentId) {
    document = await LeadDocument.findOne({ _id: leadDocumentId, lead: lead._id, deletedAt: null });
    if (!document) return next(new ApiError(404, 'Document not found'));
    Object.assign(document, fileFields);
    await document.save();
  } else {
    document = await LeadDocument.create({ lead: lead._id, name, ...fileFields });
  }

  await ActivityLog.create({
    entityType: 'Lead',
    entityId: lead._id,
    action: 'document_uploaded',
    activityType: 'DocUpload',
    channel: 'student_portal',
    subject: document.name,
    stageAtTime: lead.status,
    meta: { name: document.name, uploadedByStudent: req.user.id },
  });

  recalculateAndSaveLeadScore(lead._id).catch((err) => console.error('[scoring] recalculation failed:', err));

  return ok(res, { document }, 201);
}
