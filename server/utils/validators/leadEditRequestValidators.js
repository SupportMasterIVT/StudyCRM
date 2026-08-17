import { z } from 'zod';
import { EDITABLE_LEAD_FIELDS } from '../../models/LeadEditRequest.js';

export const createEditRequestSchema = z.object({
  requestedChanges: z
    .record(z.union([z.string(), z.null()]))
    .refine((obj) => Object.keys(obj).length > 0, { message: 'At least one field change is required' })
    .refine((obj) => Object.keys(obj).every((key) => EDITABLE_LEAD_FIELDS.includes(key)), {
      message: `Only these fields can be requested for edit: ${EDITABLE_LEAD_FIELDS.join(', ')}`,
    }),
  reason: z.string().trim().min(1, 'A reason is required'),
});

export const reviewEditRequestSchema = z.object({
  reviewNotes: z.string().trim().optional(),
});
