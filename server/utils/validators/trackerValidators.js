import { z } from 'zod';
import { emptyToUndefined } from './leadValidators.js';

// Chunk 36b — the tracker pushes a next action back onto a Lead when a counsellor
// acknowledges a deadline alert. nextFollowUpDate is optional — the tracker may just be
// setting a text action with no specific follow-up date attached.
export const nextActionSchema = z.object({
  nextAction: z.string().trim().min(1),
  nextFollowUpDate: emptyToUndefined(z.coerce.date()),
});
