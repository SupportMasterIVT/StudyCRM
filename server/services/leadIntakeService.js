import Lead from '../models/Lead.js';
import ActivityLog from '../models/ActivityLog.js';
import { normalizePhone } from '../utils/dedupKey.js';
import { PRIVACY_NOTICE_VERSION } from '../config/consent.js';
import { checkAndLogDuplicate, duplicateFieldsFromResult, linkDuplicateLog } from './duplicateEngine.js';
import { provisionStudentForLead } from './studentProvisioning.js';
import { resolveCountryProcess } from './countryProcessEngine.js';
import { syncDocumentRequirements } from './leadDocumentEngine.js';

// Chunk 34, 2026-08-07 — normalizes the enquiry form's raw degree-option label (e.g.
// "Bachelor's / UG") into Lead.targetCourseLevel's actual enum value. Done here, not
// in the WordPress PHP, so it's covered by our own test suite (test/leadIntake
// Service.test.js) rather than living as untested logic on the WordPress side. An
// unrecognized non-empty label maps to 'Other' rather than being silently dropped —
// we know *something* was selected, just not which of our exact enum values it maps
// to; an empty/missing label stays unmapped (undefined), leaving targetCourseLevel at
// the Lead schema's own default.
export function normalizeDegreeLabel(label) {
  if (!label) return undefined;
  const l = label.toLowerCase();
  if (l.includes('bachelor') || l.includes('ug')) return 'UG';
  if (l.includes('master') || l.includes('pg')) return 'PG';
  if (l.includes('phd') || l.includes('doctorate')) return 'PhD';
  if (l.includes('diploma')) return 'Diploma';
  if (l.includes('foundation')) return 'Foundation';
  return 'Other';
}

// Chunk 35 — extracted from webhookController.handleWordPressLead so the WordPress
// webhook and the MxChat poller (jobs/mxchatPoll.js) can't drift on what "creating a
// lead from an external, unauthenticated source" actually means: the same dedup
// check, the same consent stamping, the same student auto-provisioning, the same
// audit entry. One implementation, two callers — same principle as stageGate.js's
// getExitReadiness being reused by admissionChecklist.js rather than a second copy of
// the gate logic.
//
// `consent` is passed through as-is, not assumed true — a caller that only has
// low-confidence consent (e.g. the MxChat poller, where no consent-capture step
// exists in the chat flow today) must pass `consent: false` explicitly rather than
// this function silently upgrading it. `provisionStudentForLead` is deliberately
// skipped when consent is false: auto-creating a student portal login and emailing
// credentials is itself a data-processing action, and doing that off an unconsented
// capture would undermine the same principle consent gating exists to protect. A
// counsellor can still provision the student manually once real consent is captured.
//
// Chunk 34, 2026-08-07 — gained the optional "rich profile" fields the real
// studyatw.com enquiry form collects (academic history, target country/degree/budget,
// preferred callback time). All additive and optional — a caller like the simpler
// "Book a Free Consultation" form, or the MxChat poller, that only has name/email/
// phone is completely unaffected.
export async function createLeadFromExternalSource({
  name, email, phone, source, formName, consent, extraMeta = {},
  dob, gender, altPhone,
  preferredDegree, specialization, targetCountry1, additionalTargetCountries, targetIntake, budgetRange,
  tenthMarks, tenthBoard, tenthPassingYear, twelfthMarks, twelfthBoard, twelfthPassingYear,
  preferredCounsellingDateTime, notes,
}) {
  const duplicateCheck = await checkAndLogDuplicate({ name, email, phone }, source);
  if (duplicateCheck.tier === 'hard') {
    return { lead: duplicateCheck.matches[0].lead, created: false };
  }

  // Chunk 15/2 — same country-derived HRDA/Apostille stamping createLead does at
  // manual intake, so an enquiry-form lead with a known target country isn't left
  // with the flags unresolved until a counsellor happens to touch the record.
  let hrdaRequired = null;
  let apostilleRequired = null;
  if (targetCountry1) {
    ({ hrdaRequired, apostilleRequired } = await resolveCountryProcess(targetCountry1));
  }

  const lead = await Lead.create({
    name,
    email,
    phone,
    normalizedPhone: normalizePhone(phone),
    source,
    status: 'NEW',
    consentDataProcessing: consent,
    consentChannel: source,
    privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
    consentCapturedAt: new Date(),
    dob,
    gender,
    altPhone,
    targetCourseLevel: normalizeDegreeLabel(preferredDegree),
    targetField: specialization,
    targetCountry1,
    additionalTargetCountries,
    targetIntake,
    budgetRange,
    tenthMarks,
    tenthBoard,
    tenthPassingYear,
    twelfthMarks,
    twelfthBoard,
    twelfthPassingYear,
    nextFollowUpDate: preferredCounsellingDateTime,
    hrdaRequired,
    apostilleRequired,
    ...duplicateFieldsFromResult(duplicateCheck),
  });
  await linkDuplicateLog(duplicateCheck.logId, lead._id);
  if (consent) await provisionStudentForLead(lead);
  // Chunk 16 — generates the country-specific document checklist immediately, same as
  // manual intake, rather than leaving it to whenever a counsellor first opens the lead.
  if (targetCountry1) await syncDocumentRequirements(lead);

  await ActivityLog.create({
    entityType: 'Lead',
    entityId: lead._id,
    action: 'created',
    activityType: 'Created',
    channel: formName || source,
    stageAtTime: 'NEW',
    meta: { source, ...(formName ? { formName } : {}), ...extraMeta },
  });

  // The enquiry form's "Questions or Doubts" free text. Not written as a FollowUp
  // (FollowUp.counselor is a required field — there's no authenticated counsellor on
  // this external-intake path) — an ActivityLog Note entry instead, same pattern
  // Chunk 31's student-portal writes already use for actor-less/non-counselor content.
  if (notes) {
    await ActivityLog.create({
      entityType: 'Lead',
      entityId: lead._id,
      action: 'followup_logged',
      activityType: 'Note',
      channel: formName || source,
      subject: notes.length > 80 ? `${notes.slice(0, 80)}…` : notes,
      stageAtTime: 'NEW',
      meta: { type: 'note', source },
    });
  }

  return { lead, created: true };
}
