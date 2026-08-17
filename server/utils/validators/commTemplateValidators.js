import { z } from 'zod';

const editable = {
  channel: z.enum(['WhatsApp', 'Email', 'Call']), stage: z.string().trim().min(1),
  name: z.string().trim().min(1), whenToUse: z.string().trim().min(1),
  subject: z.string().trim(), body: z.string().trim().min(1),
  variables: z.array(z.enum(['Name', 'Country', 'University'])),
  requiresMarketingConsent: z.boolean(), active: z.boolean(),
};
export const updateCommTemplateSchema = z.object(Object.fromEntries(Object.entries(editable).map(([key, value]) => [key, value.optional()])))
  .refine((data) => Object.keys(data).length > 0, { message: 'No fields to update' });
export const previewCommTemplateSchema = z.object({ leadId: z.string().min(1), university: z.string().trim().optional(), body: z.string().optional(), subject: z.string().optional() });
export const sendCommTemplateSchema = previewCommTemplateSchema.extend({ body: z.string().trim().min(1), subject: z.string().trim().optional() });
