import mongoose from 'mongoose';
import { generateLeadCode, leadCodePrefixForRole } from '../utils/leadCode.js';
import Counselor from './Counselor.js';

// 13_BLUEPRINT_PIPELINE_GATES.md "The 16 stages" — replaces the original 6-status
// pipeline outright (2026-07-29 product decision). Mirrors `server/seed/pipelineStages.js`
// (the PipelineStage config collection) exactly; the gate engine (stageGate.js) is the
// only thing that changes `status` on an existing lead.
const LEAD_STATUSES = [
  'NEW',
  'CONTACTED',
  'PROFILED',
  'DOCS_COLLECT',
  'SHORTLIST',
  'APPLICATION',
  'OFFER',
  'ACCEPT_DEPOSIT',
  'VISA_PREP',
  'VISA_FILED',
  'VISA_RESULT',
  'PRE_DEPARTURE',
  'ENROLLED',
  'ALUMNI',
  'LOST',
  // Terminal, set only by the merge workflow (Chunk 8) — the record is never deleted,
  // just excluded from the normal pipeline. `duplicateOfLeadId` names the survivor.
  'MERGED',
];

const LEAD_SOURCES = ['wordpress_form', 'wordpress_chatbot', 'student_portal_signup', 'csv_import', 'manual'];

// 17_BLUEPRINT_REFERENCE_DATA.md "Sources (11)" — the lead's *acquisition* channel
// (how/where the person was acquired), distinct from `source` above (which tracks
// which system pathway created the Lead record — manual UI, webhook, CSV, etc.). The
// `BTL_` prefix is load-bearing: a future KPI dashboard matches on it, so these values
// must not be renamed without updating that query.
const ACQUISITION_SOURCES = [
  'BTL_Society',
  'BTL_School',
  'BTL_Corporate',
  'Digital_Meta',
  'Digital_Google',
  'Digital_SEO',
  'Referral',
  'WalkIn',
  'PhoneIn',
  'IEPL_Transfer',
  'Other',
];

// Forward-progress ordering for churn logic (02_ARCHITECTURE.md) — matches
// PipelineStage.order (1-14) for the 14 active/terminal-success stages. LOST and
// MERGED are deliberately excluded: they're terminal exits, not progress, and leads
// in either are excluded from churn evaluation entirely rather than treated as "stuck".
const PIPELINE_ORDER = {
  NEW: 1,
  CONTACTED: 2,
  PROFILED: 3,
  DOCS_COLLECT: 4,
  SHORTLIST: 5,
  APPLICATION: 6,
  OFFER: 7,
  ACCEPT_DEPOSIT: 8,
  VISA_PREP: 9,
  VISA_FILED: 10,
  VISA_RESULT: 11,
  PRE_DEPARTURE: 12,
  ENROLLED: 13,
  ALUMNI: 14,
};

const leadSchema = new mongoose.Schema(
  {
    leadCode: { type: String, trim: true, unique: true, sparse: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    altPhone: { type: String, trim: true, default: '' },
    altEmail: { type: String, lowercase: true, trim: true, default: '' },
    // Digits-only phone, stored alongside `phone` so duplicate lookups can match on it
    // regardless of formatting (e.g. "+91 98765-43210" vs "9876543210"). Empty when no
    // phone was given, so it's excluded from the (non-unique, query-only) index below.
    normalizedPhone: { type: String, trim: true, default: '' },
    source: { type: String, enum: LEAD_SOURCES, required: true },
    // The blueprint's "Source" (acquisition channel) — required only for manual intake
    // (enforced client-side there), left blank for the other creation paths since none
    // of them has this concept yet.
    acquisitionSource: { type: String, enum: [...ACQUISITION_SOURCES, ''], default: '' },
    sourceDetail: { type: String, trim: true, default: '' },
    campaignEvent: { type: String, trim: true, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', default: null },
    city: { type: String, trim: true, default: 'Pune' },
    areaSociety: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    dob: { type: Date, default: null },
    gender: { type: String, trim: true, default: '' },
    highestQualification: { type: String, trim: true, default: '' },
    // What the qualification is *in* — e.g. "Computer Science" for a Bachelor's. The
    // frontend only shows/asks for this once highestQualification is more specific than
    // 10th/12th; the field itself has no such restriction so stale data isn't silently
    // dropped if the qualification is changed later.
    qualificationSpecialization: { type: String, trim: true, default: '' },
    // Kept as the generic "highest qualification's passing year" for anything that
    // doesn't fit the defined education-level cascade below (highestQualification ===
    // 'Other', or legacy data from before the cascade existed) — stageGate.js's
    // passingYear check resolves to the matching cascade field when one applies, and
    // falls back to this otherwise.
    passingYear: { type: Number, default: null },
    // Education-level cascade — each level's own marks/board/passing year, shown
    // progressively based on highestQualification (12th asks for 10th+12th, Bachelor's
    // asks for 10th+12th+Bachelor's, etc., per the business's own admissions
    // requirement that the full academic history is needed, not just the latest
    // qualification). Marks is a string, not a number — real values are mixed formats
    // ("85%", "8.5 CGPA"), not a single comparable scale.
    tenthMarks: { type: String, trim: true, default: '' },
    tenthBoard: { type: String, trim: true, default: '' },
    tenthPassingYear: { type: Number, default: null },
    twelfthMarks: { type: String, trim: true, default: '' },
    twelfthBoard: { type: String, trim: true, default: '' },
    twelfthPassingYear: { type: Number, default: null },
    // A polytechnic diploma commonly follows 10th directly (skipping 12th entirely),
    // not just post-12th — this decides whether 12th's own fields belong in the
    // cascade at all for this lead, rather than assuming everyone's diploma came
    // after 12th. Blank/unset is treated as post-12th (the original assumption),
    // so existing data isn't reinterpreted.
    diplomaAfterLevel: { type: String, enum: ['', 'tenth', 'twelfth'], default: '' },
    diplomaMarks: { type: String, trim: true, default: '' },
    diplomaBoard: { type: String, trim: true, default: '' },
    diplomaPassingYear: { type: Number, default: null },
    // A Bachelor's is commonly entered via lateral entry after a Diploma, not always
    // directly after 12th — this decides whether Diploma (and, transitively, its own
    // diplomaAfterLevel fork) belongs in the cascade for this lead. Blank/unset is
    // treated as direct-after-12th (the original assumption), so existing data isn't
    // reinterpreted. Applies the same way to Master's/PhD, which sit on top of a
    // Bachelor's either way.
    bachelorsAfterLevel: { type: String, enum: ['', 'twelfth', 'diploma'], default: '' },
    bachelorsMarks: { type: String, trim: true, default: '' },
    bachelorsBoard: { type: String, trim: true, default: '' },
    bachelorsPassingYear: { type: Number, default: null },
    mastersMarks: { type: String, trim: true, default: '' },
    mastersBoard: { type: String, trim: true, default: '' },
    mastersPassingYear: { type: Number, default: null },
    phdMarks: { type: String, trim: true, default: '' },
    phdBoard: { type: String, trim: true, default: '' },
    phdPassingYear: { type: Number, default: null },
    // The one "primary" target country — deliberately left as a single scalar, not
    // folded into the array below. countryProcessEngine.js/leadDocumentEngine.js/
    // stageGate.js's CONTACTED gate/scoringEngine.js/exportController.js/
    // communicationTemplateService.js/mergeService.js all key HRDA/Apostille
    // determination, the auto-generated document checklist, and pipeline gating off
    // this one field — changing that to "the first entry of an array" would mean
    // touching every one of those, a much larger and riskier change than what was
    // actually asked for (letting a student list more country *preferences*, not
    // making the country-process machinery handle several driving countries at once).
    targetCountry1: { type: String, trim: true, default: '' },
    // 2026-08-07 — replaces the old single targetCountry2 field. Same "secondary
    // preference" role targetCountry2 always had (never drives HRDA/Apostille/
    // document requirements/gates, exactly like targetCountry2 didn't either), just
    // no longer capped at exactly one. Migrated from targetCountry2 by
    // scripts/migrateTargetCountries.js.
    additionalTargetCountries: { type: [String], default: [] },
    targetIntake: { type: String, trim: true, default: '' },
    targetCourseLevel: {
      type: String,
      enum: ['UG', 'PG', 'Diploma', 'PhD', 'Foundation', 'Other', ''],
      default: '',
    },
    targetField: { type: String, trim: true, default: '' },
    budgetRange: { type: String, trim: true, default: '' },
    parentName: { type: String, trim: true, default: '' },
    parentMobile: { type: String, trim: true, default: '' },
    parentEmail: { type: String, lowercase: true, trim: true, default: '' },
    status: { type: String, enum: LEAD_STATUSES, default: 'NEW', required: true },
    stageEnteredAt: { type: Date, default: Date.now },
    previousStage: { type: String, default: null },
    ownerAssignedAt: { type: Date, default: null },
    nextAction: { type: String, trim: true, default: '' },
    nextActionOwner: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', default: null },
    priority: { type: String, enum: ['High', 'Medium', 'Low'], default: 'Medium' },
    leadScore: { type: Number, min: 0, max: 100, default: 0 },
    // Chunk 24 — the stored explanation behind leadScore (server/services/scoringEngine.js),
    // so the Lead Detail panel renders the breakdown without recomputing it live on every
    // page load. scoreBand mirrors the blueprint's own High/Medium/Low bands — deliberately
    // NOT the same field as `priority`: priority stays manually set, the band is only ever
    // shown as a suggestion (confirmed with the user, matching the HRDA/Apostille
    // manual-override-wins convention elsewhere in this app).
    scoreBreakdown: { type: [mongoose.Schema.Types.Mixed], default: [] },
    scoreBand: { type: String, enum: ['High', 'Medium', 'Low'], default: 'Low' },
    scoreUpdatedAt: { type: Date, default: null },
    lostReason: { type: String, trim: true, default: null },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', default: null },
    nextFollowUpDate: { type: Date, default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', default: null },
    // 'ALERT' = soft-tier match (DUP-03..06, High/Medium severity), 'REVIEW' = the
    // low-severity phonetic-only match (DUP-07) — kept distinguishable so a future work
    // queue can prioritize ALERT over REVIEW.
    duplicateFlag: { type: String, enum: ['No', 'ALERT', 'REVIEW'], default: 'No' },
    duplicateOfLeadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', default: null },
    duplicateNotes: { type: String, trim: true, default: '' },
    enrolledUniversity: { type: String, trim: true, default: '' },
    enrolledCourse: { type: String, trim: true, default: '' },
    enrolledCountry: { type: String, trim: true, default: '' },
    depositDate: { type: Date, default: null },
    visaStatus: { type: String, trim: true, default: '' },
    visaDate: { type: Date, default: null },
    hrdaRequired: { type: Boolean, default: null },
    apostilleRequired: { type: Boolean, default: null },
    // Minimal, additive flags so the stage gate (Chunk 9) has something real to check
    // for SHORTLIST/VISA_PREP/PRE_DEPARTURE — no dedicated workflow UI for these yet
    // (that's Chunks 11/17/19's job), just simple togglable facts for now. Every other
    // stage's required-fields reuse existing Chunk 2 fields (depositDate, visaDate,
    // visaStatus, enrolledUniversity) or derive from the Application collection
    // (APPLICATION/OFFER, per the blueprint's own instruction) rather than adding more.
    shortlistSaved: { type: Boolean, default: false },
    visaFormSubmitted: { type: Boolean, default: false },
    financialsSubmitted: { type: Boolean, default: false },
    travelPlanConfirmed: { type: Boolean, default: false },
    housingPlanConfirmed: { type: Boolean, default: false },
    forexPlanConfirmed: { type: Boolean, default: false },
    // Churn / lead-recycling (02_ARCHITECTURE.md): a flag rather than a `status` value
    // so it doesn't disturb existing status-based logic (pipeline bar, conversion rate).
    isChurned: { type: Boolean, default: false },
    // Counts FollowUp(type:'call') entries since the last forward pipeline progress —
    // see leadController.js. Not tied to CallLog, since that only exists once the
    // (currently deferred) Exotel telephony integration is built.
    callCountSinceLastProgress: { type: Number, default: 0 },
    // DPDP consent (blueprint Chunk 4 seeded consentDataProcessing/consentCapturedAt;
    // Chunk 5 completes it). consentDataProcessing gates lead creation on every intake
    // channel; the other two are informational and never block creation.
    consentDataProcessing: { type: Boolean, default: false },
    consentMarketing: { type: Boolean, default: false },
    consentShareUniversity: { type: Boolean, default: false },
    // Stamped from server/config/consent.js at capture time — never rewritten later,
    // even if the notice version changes, so old leads keep the version they actually
    // agreed to.
    privacyNoticeVersion: { type: String, trim: true, default: '' },
    // Which intake channel captured consent (usually matches `source`, but kept as its
    // own field per the blueprint spec in case consent is ever re-captured separately).
    consentChannel: { type: String, trim: true, default: '' },
    // Optional reference to evidence of consent (e.g. a form-submission id or stored
    // screenshot URL) — free text, no upload UI; most channels have no such proof today.
    consentProofRef: { type: String, trim: true, default: '' },
    consentCapturedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

leadSchema.pre('validate', async function assignLeadCode() {
  if (!this.leadCode) {
    // Addendum, 2026-07-30 (15_BLUEPRINT_ALERTS_ROLES.md): the prefix carries who
    // sourced the lead — AGT- for an Agent, PRT- for a Partner, SATW- for everyone
    // else (including leads with no createdBy, e.g. webhook/CSV/student-signup paths
    // that predate this and don't set it).
    let prefix;
    if (this.createdBy) {
      const creator = await Counselor.findById(this.createdBy).select('role').lean();
      prefix = leadCodePrefixForRole(creator?.role);
    } else {
      prefix = leadCodePrefixForRole(null);
    }
    this.leadCode = await generateLeadCode(prefix, this.createdAt || new Date());
  }
  if (this.assignedTo && !this.ownerAssignedAt) {
    this.ownerAssignedAt = new Date();
  }
});

leadSchema.index({ status: 1, assignedTo: 1 });
leadSchema.index({ email: 1 });
leadSchema.index({ normalizedPhone: 1 });
leadSchema.index({ isChurned: 1 });

export const LeadStatuses = LEAD_STATUSES;
export const LeadSources = LEAD_SOURCES;
export const AcquisitionSources = ACQUISITION_SOURCES;
export const LeadPipelineOrder = PIPELINE_ORDER;
export default mongoose.model('Lead', leadSchema);
