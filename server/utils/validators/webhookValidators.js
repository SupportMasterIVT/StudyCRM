import { z } from 'zod';
import { optionalTrimmed, emptyToUndefined, additionalCountriesField } from './leadValidators.js';

// Chunk 34 — 2026-08-07. The real studyatw.com enquiry form (/enquiry-from/) collects
// far more than name/email/phone — academic history, target country/degree/budget,
// preferred callback time. All optional and additive: the simpler "Book a Free
// Consultation" form (/Contact2/, 5 fields) keeps working completely unchanged, since
// none of these new fields are required. Field names here are deliberately close to
// the enquiry form's own labels (not the internal Lead field names) so the WordPress
// side has an obvious mapping to make from its $_POST keys — value normalization
// (e.g. "Bachelor's / UG" -> the Lead's actual 'UG' enum value) happens server-side in
// leadIntakeService.js, not in PHP, so it's covered by our own test suite.
// preferredCounsellingDateTime is free text on the real form (e.g. "4pm", "morning"),
// not a date picker, so it very often isn't a value JS's Date can parse. Previously an
// unparseable value here made z.coerce.date() throw, rejecting the ENTIRE submission —
// so a lead was silently lost just because someone typed "4pm" instead of a full
// date/time. Stripped out here before per-field validation runs; the original text is
// preserved in notes instead of being discarded, and preferredCounsellingDateTime is
// left out of the payload so Lead.nextFollowUpDate (a real Date field) never sees it.
function dropUnparseableCounsellingDateTime(raw) {
  if (!raw || typeof raw !== 'object') return raw;
  const value = raw.preferredCounsellingDateTime;
  if (typeof value !== 'string' || value.trim() === '') return raw;
  if (!Number.isNaN(new Date(value).getTime())) return raw;
  const note = `Preferred callback time: ${value.trim()}`;
  return {
    ...raw,
    preferredCounsellingDateTime: undefined,
    notes: raw.notes ? `${raw.notes}\n${note}` : note,
  };
}

const wordpressLeadObjectSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().trim().optional(),
  formName: z.string().trim().optional(),
  source: z.enum(['wordpress_form', 'wordpress_chatbot']).optional().default('wordpress_form'),
  // Chunk 5: every intake channel requires affirmative data-processing consent.
  consent: z.literal(true, {
    errorMap: () => ({ message: 'Data-processing consent is required' }),
  }),

  // --- Enquiry-form fields below, all optional/additive (Chunk 34, 2026-08-07) ---
  dob: emptyToUndefined(z.coerce.date()),
  gender: optionalTrimmed(),
  altPhone: optionalTrimmed(),
  // Raw label as shown on the form (e.g. "Bachelor's / UG") — normalized to Lead's
  // targetCourseLevel enum in leadIntakeService.js, not here.
  preferredDegree: optionalTrimmed(),
  specialization: optionalTrimmed(),
  targetCountry1: optionalTrimmed(),
  // Accepts either a single string (a plain HTML form field) or an array — see
  // additionalCountriesField's own comment.
  additionalTargetCountries: additionalCountriesField(),
  targetIntake: optionalTrimmed(),
  budgetRange: optionalTrimmed(),
  tenthMarks: optionalTrimmed(),
  tenthBoard: optionalTrimmed(),
  tenthPassingYear: emptyToUndefined(z.coerce.number().int()),
  twelfthMarks: optionalTrimmed(),
  twelfthBoard: optionalTrimmed(),
  twelfthPassingYear: emptyToUndefined(z.coerce.number().int()),
  // The form's "Preferred Counselling Date/Time" -> Lead.nextFollowUpDate.
  preferredCounsellingDateTime: emptyToUndefined(z.coerce.date()),
  // The form's "Questions or Doubts" -> the lead's first note (same pattern as manual
  // intake's own `notes` field).
  notes: optionalTrimmed(),
}).transform((data) => {
  // The real enquiry form's "Preferred Countries" field is a single comma-separated
  // text box, not a multi-select — WordPress has no clean way to split it into
  // targetCountry1 + additionalTargetCountries itself, so that split happens here
  // instead. First value becomes the primary targetCountry1 (drives HRDA/Apostille
  // and document-requirement logic); any remaining values are appended to
  // additionalTargetCountries.
  if (data.targetCountry1 && data.targetCountry1.includes(',')) {
    const [first, ...rest] = data.targetCountry1.split(',').map((s) => s.trim()).filter(Boolean);
    data.targetCountry1 = first;
    if (rest.length) {
      data.additionalTargetCountries = [...(data.additionalTargetCountries || []), ...rest];
    }
  }
  return data;
});

export const wordpressLeadSchema = z.preprocess(dropUnparseableCounsellingDateTime, wordpressLeadObjectSchema);
