import { z } from 'zod';

const ASK_MOMENTS = ['Post-offer', 'Post-visa', 'Pre-departure', 'Alumni 30/90 day', 'Parent satisfaction call'];
const RECOGNITION_TYPES = ['Thank you', 'Certificate', 'Fee credit (ethical)', 'Priority counselling for sibling', 'None'];
const RECOGNITION_STATUSES = ['Pending', 'Completed'];

export const createReferralSchema = z
  .object({
    newLead: z.string().min(1),
    referrerLead: z.string().trim().optional(),
    referrerMobile: z.string().trim().optional(),
    referrerName: z.string().trim().optional(),
    askMoment: z.enum(ASK_MOMENTS).optional(),
    recognitionType: z.enum(RECOGNITION_TYPES).optional(),
    notes: z.string().trim().optional(),
  })
  .refine((data) => !!data.referrerLead || !!data.referrerMobile, {
    message: 'Either referrerLead or referrerMobile is required',
    path: ['referrerLead'],
  });

export const updateReferralSchema = z
  .object({
    askMoment: z.enum(ASK_MOMENTS).nullable().optional(),
    recognitionType: z.enum(RECOGNITION_TYPES).optional(),
    recognitionStatus: z.enum(RECOGNITION_STATUSES).optional(),
    notes: z.string().trim().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'No fields to update' });

export const AskMoments = ASK_MOMENTS;
export const RecognitionTypes = RECOGNITION_TYPES;
export const RecognitionStatuses = RECOGNITION_STATUSES;
