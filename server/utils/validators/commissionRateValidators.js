import { z } from 'zod';

const fields = {
  payeeType: z.enum(['Agent', 'Partner', 'Counsellor']),
  tier: z.string().trim().min(1),
  triggerEvent: z.string().trim().min(1),
  rateType: z.enum(['Percentage', 'Fixed_INR', 'Points', 'TBD']),
  rateValue: z.number().nonnegative().nullable(),
  payoutTiming: z.string().trim().min(1),
  effectiveFrom: z.coerce.date(),
  effectiveTo: z.coerce.date().nullable(),
  decisionStatus: z.enum(['pending', 'confirmed']),
  notes: z.string().trim(),
  active: z.boolean(),
};

function validateConfirmed(data, ctx) {
  if (data.decisionStatus === 'confirmed' && (data.rateType === 'TBD' || data.rateValue == null)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'A confirmed rate requires a real rate type and value' });
  }
  if (data.effectiveTo && data.effectiveFrom && data.effectiveTo < data.effectiveFrom) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Effective To must be on or after Effective From' });
  }
}

export const createCommissionRateSchema = z.object(fields).superRefine(validateConfirmed);
export const updateCommissionRateSchema = z.object(Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.optional()])))
  .refine((data) => Object.keys(data).length > 0, { message: 'No fields to update' });
