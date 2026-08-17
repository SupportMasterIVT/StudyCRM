import { z } from 'zod';

export const importRowSchema = z.object({
  rowNumber: z.number().optional(),
  name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().trim().optional(),
  // parseLeadFile.js already filters missing-consent rows out into `errors`, never into
  // `rows` — re-validated here anyway since commit never trusts the client blindly.
  consent: z.literal(true, {
    errorMap: () => ({ message: 'Missing data-processing consent' }),
  }),
});

export const commitImportSchema = z.object({
  rows: z.array(importRowSchema).min(1),
});
