import { z } from 'zod';

export const mergeLeadsSchema = z.object({
  leadIdA: z.string().min(1),
  leadIdB: z.string().min(1),
  // Keyed by field name, e.g. { city: 'loser' } — only fields prepareMerge() finds
  // actually conflicting are applied; extra/unknown keys are harmlessly ignored.
  resolutions: z.record(z.string(), z.enum(['survivor', 'loser'])).optional().default({}),
});
