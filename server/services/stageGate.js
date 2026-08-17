import PipelineStage from '../models/config/PipelineStage.js';
import Application from '../models/Application.js';
import LeadDocument from '../models/LeadDocument.js';
import DocumentRequirement from '../models/config/DocumentRequirement.js';

// 13_BLUEPRINT_PIPELINE_GATES.md "the gate rule" — the ONE centralized transition
// check, called by every path that can change a Lead's status (API today; import/merge/
// automation later). Never reimplement this inline elsewhere — a second copy drifts
// silently, which is exactly what the blueprint doc warns against.

// Which education-cascade level's own passing-year field corresponds to each
// highestQualification value — 'Other' (or anything unrecognized) has no defined
// level, so it falls back to the generic Lead.passingYear field below.
const PASSING_YEAR_LEVEL_BY_QUALIFICATION = {
  '10th / High School': 'tenth',
  '12th / Higher Secondary': 'twelfth',
  Diploma: 'diploma',
  "Bachelor's Degree": 'bachelors',
  "Master's Degree": 'masters',
  'Doctorate (PhD)': 'phd',
};

// Maps a PipelineStage.requiredFieldsToExit entry to how it's actually satisfied.
// Most map straight to a Lead field; a few reuse existing Chunk 2 fields under a
// different conceptual name (documented per-field) rather than adding redundant ones.
const FIELD_CHECKS = {
  assignedTo: (lead) => !!lead.assignedTo,
  nextAction: (lead) => !!lead.nextAction?.trim(),
  targetCountry1: (lead) => !!lead.targetCountry1?.trim(),
  targetCourseLevel: (lead) => !!lead.targetCourseLevel,
  highestQualification: (lead) => !!lead.highestQualification?.trim(),
  // Resolves to the education-cascade field matching the lead's own
  // highestQualification (e.g. bachelorsPassingYear for a Bachelor's-qualified lead)
  // rather than the old single generic field, now that the Academic & Target Profile
  // section asks for each level's own year instead of one flat "Passing Year".
  passingYear: (lead) => {
    const level = PASSING_YEAR_LEVEL_BY_QUALIFICATION[lead.highestQualification];
    return level ? !!lead[`${level}PassingYear`] : !!lead.passingYear;
  },
  budgetRange: (lead) => !!lead.budgetRange?.trim(),
  targetIntake: (lead) => !!lead.targetIntake?.trim(),
  shortlist: (lead) => !!lead.shortlistSaved,
  visaForm: (lead) => !!lead.visaFormSubmitted,
  financials: (lead) => !!lead.financialsSubmitted,
  // Reuses Lead.visaDate (Chunk 2, "visa filed on") as "submission proof exists".
  visaReceipt: (lead) => !!lead.visaDate,
  // Reuses Lead.visaStatus (Chunk 2 free-text field) as "result recorded".
  visaResult: (lead) => !!lead.visaStatus?.trim(),
  travelPlan: (lead) => !!lead.travelPlanConfirmed,
  housingPlan: (lead) => !!lead.housingPlanConfirmed,
  forexPlan: (lead) => !!lead.forexPlanConfirmed,
  // Reuses Lead.enrolledUniversity (Chunk 2) as "enrollment confirmed".
  enrollmentConfirmation: (lead) => !!lead.enrolledUniversity?.trim(),
  lostReason: (lead) => !!lead.lostReason?.trim(),
  duplicateOfLeadId: (lead) => !!lead.duplicateOfLeadId,
};

// APPLICATION, OFFER, and ACCEPT_DEPOSIT explicitly read from the Application
// collection per the blueprint doc ("the gate for these... stages reads from the
// Application collection, not from fields on the lead") — Chunk 22's own 11-value
// status enum plus the isChosen/depositPaid fields now make all three real.
// Exported (Chunk 28) so the KPI dashboard's "Applications submitted"/"Offers in hand"
// metrics reuse the exact same definitions the pipeline gate itself uses, rather than a
// second, re-typed copy that could silently drift from what the gate actually checks.
export const SUBMITTED_OR_BEYOND = [
  'submitted',
  'under_review',
  'offer_conditional',
  'offer_unconditional',
  'accepted',
  'deposit_paid',
  'cas_i20_coe_issued',
];
export const OFFER_OR_BEYOND = ['offer_conditional', 'offer_unconditional', 'accepted', 'deposit_paid', 'cas_i20_coe_issued'];

const ASYNC_FIELD_CHECKS = {
  submittedApplication: (lead) =>
    Application.exists({ lead: lead._id, deletedAt: null, status: { $in: SUBMITTED_OR_BEYOND } }),
  offerOnFile: (lead) =>
    Application.exists({ lead: lead._id, deletedAt: null, status: { $in: OFFER_OR_BEYOND } }),
  // Chunk 22 — "Deposit on the chosen application allows ACCEPT_DEPOSIT"
  // (16_BLUEPRINT_MODULES.md). Previously read lead.depositDate, a field nothing
  // wrote to; now reads the real chosen application's own deposit flag.
  depositProof: (lead) =>
    Application.exists({ lead: lead._id, deletedAt: null, isChosen: true, depositPaid: true }),
};

async function checkField(fieldName, lead) {
  if (FIELD_CHECKS[fieldName]) return Boolean(FIELD_CHECKS[fieldName](lead));
  if (ASYNC_FIELD_CHECKS[fieldName]) return Boolean(await ASYNC_FIELD_CHECKS[fieldName](lead));
  // An unrecognized field name in the config is a data/config bug — fail closed
  // (block) rather than silently pass, so it surfaces immediately instead of quietly
  // disabling a gate.
  return false;
}

// Chunk 18 — the real per-document gate, wherever DocumentRequirement actually has
// mandatory ('Yes') rows for this stage: each such requirement must have a matching
// LeadDocument at status Verified (real, checked) or Waived (approved override, Q15) —
// not just "some file exists somewhere," the honest limitation the old count-only proxy
// below carried. Returns null (not "no failures" — "no coverage, caller should fall
// back to the legacy proxy") when this stage has zero DocumentRequirement rows to check
// against, which is still true for OFFER/ACCEPT_DEPOSIT/VISA_RESULT/PRE_DEPARTURE/
// ENROLLED — the blueprint's own document master has no fine-grained rows there, so
// downgrading those stages' gate to "unenforced" would be worse than keeping the proxy.
// Exported (Chunk 20) so missingDocsCheck.js's ALT-06 sweep reuses this exact logic
// instead of a second copy of "what counts as missing."
export async function checkMandatoryDocuments(stage, lead) {
  const country = (lead.targetCountry1 || '').trim();
  const requirements = await DocumentRequirement.find({
    active: true,
    mandatory: 'Yes',
    requiredAtStage: stage.code,
    country: country ? { $in: ['General', country] } : 'General',
  });
  if (requirements.length === 0) return null;

  const existing = await LeadDocument.find({
    lead: lead._id,
    deletedAt: null,
    documentRequirement: { $in: requirements.map((r) => r._id) },
  });
  const byRequirement = new Map(existing.map((d) => [String(d.documentRequirement), d]));

  const failures = [];
  for (const requirement of requirements) {
    const doc = byRequirement.get(String(requirement._id));
    const resolved = doc && ['Verified', 'Waived'].includes(doc.status);
    if (!resolved) {
      failures.push({ type: 'document', item: requirement.name, status: doc ? doc.status : 'Not uploaded' });
    }
  }
  return failures;
}

// Required-docs-to-exit are named document-type keys (e.g. "offer_letter") with no
// per-requirement instance tracking — used only as a fallback now (Chunk 18) for a
// stage checkMandatoryDocuments has no real DocumentRequirement coverage for. Count of
// uploaded LeadDocuments must at least meet the number of named requirements —
// deliberately not claiming to verify *which* documents, only *how many*, same honest
// limitation as before for the stages this still applies to.
async function checkRequiredDocsFallback(requiredDocsToExit, lead) {
  if (!requiredDocsToExit?.length) return null;
  const count = await LeadDocument.countDocuments({ lead: lead._id, deletedAt: null });
  if (count >= requiredDocsToExit.length) return null;
  return {
    type: 'document',
    item: `${requiredDocsToExit.length} required document(s)`,
    status: `${count} of ${requiredDocsToExit.length} uploaded`,
  };
}

async function checkRequiredDocs(stage, lead) {
  const precise = await checkMandatoryDocuments(stage, lead);
  if (precise !== null) return precise;
  const fallback = await checkRequiredDocsFallback(stage.requiredDocsToExit, lead);
  return fallback ? [fallback] : [];
}

// HRDA/Apostille — a real check against LeadDocument's own per-document status, not a
// stub. Evaluated specifically at the VISA_PREP exit: the per-stage detail table names
// this as VISA_PREP's own blocking condition, and applying the general 5-condition rule
// to every earlier transition would nonsensically block a Germany lead at
// NEW→CONTACTED before any attestation work could even begin.
// Chunk 18 — scoped to `documentRequirement != null` (real checklist rows, Chunk 16)
// only, not every LeadDocument the lead has. An ad hoc upload with its attestation
// dropdown manually set to 'Completed' by a counselor (no real attestation behind it)
// must not be able to satisfy this gate — only a document that's actually a tracked
// requirement counts.
async function checkAttestations(lead, fromStageCode) {
  if (fromStageCode !== 'VISA_PREP') return [];
  const failures = [];

  for (const [requiredFlag, statusField, label] of [
    ['hrdaRequired', 'hrdaStatus', 'HRDA attestation'],
    ['apostilleRequired', 'apostilleStatus', 'Apostille attestation'],
  ]) {
    if (!lead[requiredFlag]) continue;
    const [hasPending, hasComplete] = await Promise.all([
      LeadDocument.exists({ lead: lead._id, deletedAt: null, documentRequirement: { $ne: null }, [statusField]: 'Pending' }),
      LeadDocument.exists({ lead: lead._id, deletedAt: null, documentRequirement: { $ne: null }, [statusField]: 'Completed' }),
    ]);
    if (hasPending || !hasComplete) {
      failures.push({ type: 'attestation', item: label, status: hasPending ? 'Pending' : 'Not started' });
    }
  }
  return failures;
}

// Shared by evaluateTransition and getExitReadiness — the required-fields/docs/
// attestation portion of the gate, independent of what the target stage is.
async function evaluateExitRequirements(stage, lead) {
  const failures = [];
  for (const fieldName of stage.requiredFieldsToExit) {
    // eslint-disable-next-line no-await-in-loop -- small, fixed-size list per stage
    const satisfied = await checkField(fieldName, lead);
    if (!satisfied) failures.push({ type: 'field', item: fieldName, status: 'Missing' });
  }

  failures.push(...(await checkRequiredDocs(stage, lead)));

  failures.push(...(await checkAttestations(lead, stage.code)));
  return failures;
}

// Read-only check of whether `lead` currently satisfies its own stage's exit
// requirements — used by the migration script's missing-stage-data report so a lead
// can be flagged as "on a valid stage but not ready to advance" without needing a
// specific target status. Terminal stages (ALUMNI, MERGED) have nothing to exit into.
export async function getExitReadiness(lead) {
  const stage = await PipelineStage.findOne({ code: lead.status, active: true });
  if (!stage) {
    return { ready: false, failures: [{ type: 'config', item: 'Current stage', status: 'Not configured' }] };
  }
  if (stage.terminal) return { ready: true, failures: [] };

  const failures = await evaluateExitRequirements(stage, lead);
  return { ready: failures.length === 0, failures };
}

// Evaluates whether `lead` can move to `targetStatus`. Read-only — never mutates.
// Returns { allowed: true } or { allowed: false, failures: [{ type, item, status }] }.
export async function evaluateTransition(lead, targetStatus, { lostReason, actorCanSeeAll } = {}) {
  // Manager-only reopen — LOST -> NEW requires Can_See_All (Chunk 13's permission flag).
  if (lead.status === 'LOST' && targetStatus === 'NEW') {
    if (!actorCanSeeAll) {
      return { allowed: false, failures: [{ type: 'permission', item: 'Reopen from Lost', status: 'Admin only' }] };
    }
    return { allowed: true };
  }

  const currentStage = await PipelineStage.findOne({ code: lead.status, active: true });
  if (!currentStage) {
    return { allowed: false, failures: [{ type: 'config', item: 'Current stage', status: 'Not configured' }] };
  }

  if (!currentStage.allowedNextStages.includes(targetStatus)) {
    return {
      allowed: false,
      failures: [{ type: 'transition', item: `${lead.status} → ${targetStatus}`, status: 'Not an allowed next stage' }],
    };
  }

  // LOST cannot be saved without a reason — rejected outright, not warned.
  if (targetStatus === 'LOST') {
    const reason = lostReason !== undefined ? lostReason : lead.lostReason;
    if (!reason || !reason.trim()) {
      return { allowed: false, failures: [{ type: 'field', item: 'Lost reason', status: 'Required' }] };
    }
    return { allowed: true };
  }

  const failures = await evaluateExitRequirements(currentStage, lead);
  return failures.length > 0 ? { allowed: false, failures } : { allowed: true };
}
