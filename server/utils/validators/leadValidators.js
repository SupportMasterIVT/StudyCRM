import { z } from 'zod';
import { LeadStatuses, AcquisitionSources } from '../../models/Lead.js';

export const optionalTrimmed = () => z.string().trim().optional();
export const emptyToUndefined = (schema) =>
  z.preprocess((v) => (v === '' || v === null ? undefined : v), schema.optional());
// 2026-08-07 — shared by every schema that accepts Lead.additionalTargetCountries
// (createLeadSchema/updateLeadSchema here, plus studentValidators.js/
// webhookValidators.js) so the four don't drift on how it's validated. Empty
// strings filtered out (a student adding then clearing a country slot in the UI
// shouldn't save a blank entry) rather than rejected. Also accepts a single plain
// string (wrapped into a one-item array) — the internal Lead forms always send a
// real array, but a hand-coded WordPress form field is naturally just one string
// value, and requiring the WordPress side to build an array-shaped field for this
// would be an unnecessary ask.
export const additionalCountriesField = () =>
  z.preprocess((v) => {
    if (Array.isArray(v)) return v.map((s) => String(s).trim()).filter(Boolean);
    if (typeof v === 'string' && v.trim()) return [v.trim()];
    return v;
  }, z.array(z.string().trim()).optional());

// Education-level cascade (10th -> 12th -> Diploma -> Bachelor's -> Master's -> PhD) —
// shared between create and update since both accept the same shape. Spread into both
// schemas below instead of repeating all 18 fields twice.
export const EDUCATION_CASCADE_FIELDS = {
  tenthMarks: optionalTrimmed(),
  tenthBoard: optionalTrimmed(),
  tenthPassingYear: emptyToUndefined(z.coerce.number().int()),
  twelfthMarks: optionalTrimmed(),
  twelfthBoard: optionalTrimmed(),
  twelfthPassingYear: emptyToUndefined(z.coerce.number().int()),
  // A polytechnic diploma commonly follows 10th directly, skipping 12th — this says
  // which one applies for this lead, rather than assuming everyone's diploma came
  // after 12th.
  diplomaAfterLevel: emptyToUndefined(z.enum(['tenth', 'twelfth'])),
  diplomaMarks: optionalTrimmed(),
  diplomaBoard: optionalTrimmed(),
  diplomaPassingYear: emptyToUndefined(z.coerce.number().int()),
  // A Bachelor's is commonly entered via lateral entry after a Diploma, not always
  // directly after 12th — this says which path applies for this lead.
  bachelorsAfterLevel: emptyToUndefined(z.enum(['twelfth', 'diploma'])),
  bachelorsMarks: optionalTrimmed(),
  bachelorsBoard: optionalTrimmed(),
  bachelorsPassingYear: emptyToUndefined(z.coerce.number().int()),
  mastersMarks: optionalTrimmed(),
  mastersBoard: optionalTrimmed(),
  mastersPassingYear: emptyToUndefined(z.coerce.number().int()),
  phdMarks: optionalTrimmed(),
  phdBoard: optionalTrimmed(),
  phdPassingYear: emptyToUndefined(z.coerce.number().int()),
};

// Only the fields the duplicate engine actually checks — a subset of createLeadSchema,
// used by the pre-create preview step (Chunk 7).
export const previewDuplicateSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().trim().optional(),
  city: optionalTrimmed(),
  dob: emptyToUndefined(z.coerce.date()),
  parentMobile: optionalTrimmed(),
  altPhone: optionalTrimmed(),
  altEmail: emptyToUndefined(z.string().email()),
});

export const createLeadSchema = z.object({
  // Source & campaign
  acquisitionSource: z.enum(AcquisitionSources, {
    errorMap: () => ({ message: 'Source is required' }),
  }),
  sourceDetail: optionalTrimmed(),
  campaignEvent: optionalTrimmed(),
  // Chunk 25 — required (checked in the controller, not here, same pattern as consent
  // enforcement) only when acquisitionSource is 'Referral'.
  referrerLeadId: optionalTrimmed(),
  referrerMobile: optionalTrimmed(),
  // Personal information
  name: z.string().min(1),
  dob: emptyToUndefined(z.coerce.date()),
  gender: optionalTrimmed(),
  // Contact information
  email: z.string().email(),
  phone: z.string().trim().optional(),
  altPhone: optionalTrimmed(),
  altEmail: emptyToUndefined(z.string().email()),
  // Location
  city: optionalTrimmed(),
  areaSociety: optionalTrimmed(),
  state: optionalTrimmed(),
  // Academic profile
  highestQualification: optionalTrimmed(),
  qualificationSpecialization: optionalTrimmed(),
  passingYear: emptyToUndefined(z.coerce.number().int()),
  ...EDUCATION_CASCADE_FIELDS,
  // Country & intake interests
  targetCountry1: optionalTrimmed(),
  // 2026-08-07 — replaces the old single targetCountry2 field; same "secondary
  // preference" role, no longer capped at exactly one. Empty strings filtered out
  // (a student adding then clearing a country slot in the UI shouldn't save a blank
  // entry) rather than rejected.
  additionalTargetCountries: additionalCountriesField(),
  targetIntake: optionalTrimmed(),
  targetCourseLevel: emptyToUndefined(z.enum(['UG', 'PG', 'Diploma', 'PhD', 'Foundation', 'Other'])),
  targetField: optionalTrimmed(),
  budgetRange: optionalTrimmed(),
  // Parent / guardian
  parentName: optionalTrimmed(),
  parentMobile: optionalTrimmed(),
  parentEmail: emptyToUndefined(z.string().email()),
  // Ownership & priority
  assignedTo: z.string().optional(),
  priority: z.enum(['High', 'Medium', 'Low']).optional(),
  // Next action
  nextAction: optionalTrimmed(),
  nextFollowUpDate: emptyToUndefined(z.coerce.date()),
  // DPDP consent — data-processing must be affirmatively true, not just present;
  // marketing/university-sharing are informational and optional.
  consentDataProcessing: z.literal(true, {
    errorMap: () => ({ message: 'Data-processing consent is required to create a lead' }),
  }),
  consentMarketing: z.boolean().optional().default(false),
  consentShareUniversity: z.boolean().optional().default(false),
  // Initial notes — not a Lead field, written as a FollowUp by the controller
  notes: optionalTrimmed(),
});

export const updateLeadSchema = z
  .object({
    status: z.enum(LeadStatuses).optional(),
    lostReason: z.string().trim().nullable().optional(),
    // Previously create-only, so a lead created before this field existed (or via a
    // path that didn't collect it) could never be corrected or backfilled afterward.
    acquisitionSource: z.enum(AcquisitionSources).optional(),
    assignedTo: z.string().nullable().optional(),
    nextFollowUpDate: z.coerce.date().nullable().optional(),
    // Previously only settable at creation — NEW's own exit gate requires it, so it
    // must be editable afterward too, or the gate could never be satisfied (Chunk 9).
    nextAction: z.string().trim().optional(),
    // Profile fields — same gap as nextAction above: CONTACTED's and PROFILED's own
    // exit gates require these, but they were only ever settable at creation time.
    // A counselor filling these in *is* the CONTACTED/PROFILED conversation itself, so
    // they must be editable after creation, not just at intake (Chunk 9).
    city: optionalTrimmed(),
    areaSociety: optionalTrimmed(),
    state: optionalTrimmed(),
    dob: emptyToUndefined(z.coerce.date()),
    gender: optionalTrimmed(),
    highestQualification: optionalTrimmed(),
    qualificationSpecialization: optionalTrimmed(),
    passingYear: emptyToUndefined(z.coerce.number().int()),
    ...EDUCATION_CASCADE_FIELDS,
    targetCountry1: optionalTrimmed(),
    additionalTargetCountries: additionalCountriesField(),
    targetIntake: optionalTrimmed(),
    targetCourseLevel: emptyToUndefined(z.enum(['UG', 'PG', 'Diploma', 'PhD', 'Foundation', 'Other'])),
    targetField: optionalTrimmed(),
    budgetRange: optionalTrimmed(),
    parentName: optionalTrimmed(),
    parentMobile: optionalTrimmed(),
    parentEmail: emptyToUndefined(z.string().email()),
    priority: z.enum(['High', 'Medium', 'Low']).optional(),
    // Chunk 15 — normally auto-derived from Target_Country_1 (countryProcessEngine.js)
    // whenever the country changes, but also independently editable: the manual
    // per-lead counsellor toggle that resolves USA's Apostille "Sometimes" (Q6) and any
    // Often/Conditional document's country-level equivalent (Q9).
    hrdaRequired: z.boolean().nullable().optional(),
    apostilleRequired: z.boolean().nullable().optional(),
    // Gate-support fields (Chunk 9) — no dedicated workflow UI for most of these yet,
    // accepted directly so a stage's exit condition is satisfiable at all.
    shortlistSaved: z.boolean().optional(),
    depositDate: z.coerce.date().nullable().optional(),
    visaFormSubmitted: z.boolean().optional(),
    financialsSubmitted: z.boolean().optional(),
    visaDate: z.coerce.date().nullable().optional(),
    visaStatus: z.string().trim().optional(),
    travelPlanConfirmed: z.boolean().optional(),
    housingPlanConfirmed: z.boolean().optional(),
    forexPlanConfirmed: z.boolean().optional(),
    enrolledUniversity: z.string().trim().optional(),
    enrolledCourse: z.string().trim().optional(),
    enrolledCountry: z.string().trim().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'No fields to update' });

export const createFollowUpSchema = z.object({
  type: z.enum(['call', 'email', 'note', 'meeting']),
  notes: z.string().trim().optional(),
  nextFollowUpDate: z.coerce.date().nullable().optional(),
});
