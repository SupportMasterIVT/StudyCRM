import { z } from 'zod';
import { EDUCATION_CASCADE_FIELDS, optionalTrimmed, emptyToUndefined, additionalCountriesField } from './leadValidators.js';

export const updateStudentStatusSchema = z.object({
  isActive: z.boolean(),
});

// Chunk 31 — self-service profile edit. `.strict()` so an unlisted key (most
// importantly `email`, the student's login identity) is a 400, not a silently
// dropped field — login-identity protection enforced at the schema boundary, not by
// hoping the controller remembers to omit it.
export const updateMyProfileSchema = z
  .object({
    name: z.string().trim().min(1).optional(),
    dob: emptyToUndefined(z.coerce.date()),
    gender: optionalTrimmed(),
    phone: optionalTrimmed(),
    altPhone: optionalTrimmed(),
    altEmail: emptyToUndefined(z.string().email()),
    city: optionalTrimmed(),
    areaSociety: optionalTrimmed(),
    state: optionalTrimmed(),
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
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, { message: 'No fields to update' });

// consentDataProcessing is deliberately not here — it gates lead/account validity
// elsewhere in the app, so it stays read-only through this surface (confirmed with
// the user). Only the two informational consents double as "contact preferences".
export const updateMyConsentSchema = z
  .object({
    consentMarketing: z.boolean().optional(),
    consentShareUniversity: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, { message: 'No fields to update' });

export const changeMyPasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

// Chunk 33 — deliberately narrower than the employee-side uploadLeadDocumentSchema:
// no `apostilleStatus`/`hrdaStatus` fields. Those are a counselor attestation
// judgment, not something a student self-declares — omitting them here (rather than
// accepting and ignoring) means a student request naming them is rejected outright by
// `.strict()` instead of silently doing nothing, same login-identity-protection
// pattern as updateMyProfileSchema.
export const uploadMyDocumentSchema = z
  .object({
    name: z.string().trim().min(1).optional(),
    leadDocumentId: z.string().trim().optional(),
  })
  .strict()
  .refine((data) => data.leadDocumentId || (data.name && data.name.length > 0), {
    message: 'name is required for an ad hoc upload (or pass leadDocumentId to fill an existing requirement)',
    path: ['name'],
  });
