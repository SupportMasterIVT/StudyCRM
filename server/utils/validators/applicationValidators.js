import { z } from 'zod';

const APPLICATION_STATUSES = [
  'not_started',
  'draft',
  'submitted',
  'under_review',
  'offer_conditional',
  'offer_unconditional',
  'accepted',
  'deposit_paid',
  'cas_i20_coe_issued',
  'rejected',
  'withdrawn',
];

export const createApplicationSchema = z.object({
  lead: z.string().min(1),
  destinationCountry: z.string().trim().optional(),
  targetUniversity: z.string().trim().optional(),
  targetCourse: z.string().trim().optional(),
  intake: z.string().trim().optional(),
});

const checklistItemSchema = z.object({
  name: z.string().min(1),
  status: z.enum(['pending', 'received', 'submitted']),
});

export const updateApplicationSchema = z
  .object({
    destinationCountry: z.string().trim().optional(),
    targetUniversity: z.string().trim().optional(),
    targetCourse: z.string().trim().optional(),
    intake: z.string().trim().optional(),
    status: z.enum(APPLICATION_STATUSES).optional(),
    documentChecklist: z.array(checklistItemSchema).optional(),
    applicationRef: z.string().trim().optional(),
    offerType: z.enum(['Conditional', 'Unconditional']).nullable().optional(),
    offerDate: z.coerce.date().nullable().optional(),
    offerDeadline: z.coerce.date().nullable().optional(),
    depositPaid: z.boolean().optional(),
    depositAmount: z.number().nullable().optional(),
    depositDate: z.coerce.date().nullable().optional(),
    casI20CoeRef: z.string().trim().optional(),
    casI20CoeDate: z.coerce.date().nullable().optional(),
    isChosen: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'No fields to update' });

export const ApplicationStatuses = APPLICATION_STATUSES;
