import { z } from 'zod';

const optionalTrimmed = (schema) =>
  schema
    .nullish()
    .transform((v) => (v === undefined || v === '' ? null : v));

// Mirrors studyatw_tracker/app/schemas.py's ProgrammeCreate plus the DB column-length
// caps confirmed from models.py (record_code/source_url) — Pydantic doesn't enforce
// String(N) length itself, so catching it here avoids a confusing DB-level error from
// the tracker at commit time. Re-run on every row at commit — nothing from the client
// (including what parseProgrammeFile.js already produced at preview time) is trusted.
export const programmeImportRowSchema = z
  .object({
    rowNumber: z.number().optional(),
    record_code: z.string().trim().min(1).max(32, 'Record code must be 32 characters or fewer'),
    country: z.string().trim().min(1),
    university: z.string().trim().min(1),
    campus: optionalTrimmed(z.string().trim()),
    degree_level: z.string().trim().min(1),
    course_field: z.string().trim().min(1),
    intake_label: z.string().trim().min(1),
    intake_start: optionalTrimmed(z.string().trim()),
    priority_deadline: optionalTrimmed(z.string().trim()),
    final_deadline: optionalTrimmed(z.string().trim()),
    tuition_inr_approx: z.number().nullish(),
    min_ielts: z.number().nullish(),
    scholarship_likely: optionalTrimmed(z.string().trim()),
    post_study_work: optionalTrimmed(z.string().trim()),
    status: z.string().trim().min(1).default('Open'),
    source_url: optionalTrimmed(z.string().trim().max(512, 'Source URL must be 512 characters or fewer')),
    counsellor_notes: optionalTrimmed(z.string().trim()),
  })
  .refine((data) => !(['Open', 'Limited'].includes(data.status) && !data.source_url), {
    message: 'Source URL is required when status is Open or Limited',
    path: ['source_url'],
  });
