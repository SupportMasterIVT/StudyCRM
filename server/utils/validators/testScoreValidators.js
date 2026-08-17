import { z } from 'zod';

const TEST_TYPES = ['IELTS', 'TOEFL', 'PTE', 'Duolingo', 'GRE', 'GMAT', 'SAT', 'Other'];
const STATUSES = ['Planned', 'Booked', 'Appeared', 'Valid', 'Expired', 'Retake Needed'];

export const createTestScoreSchema = z.object({
  lead: z.string().min(1),
  testType: z.enum(TEST_TYPES),
  overall: z.number().nullable().optional(),
  listening: z.number().nullable().optional(),
  reading: z.number().nullable().optional(),
  writing: z.number().nullable().optional(),
  speaking: z.number().nullable().optional(),
  testDate: z.coerce.date().nullable().optional(),
  validUntil: z.coerce.date().nullable().optional(),
  trfRef: z.string().trim().optional(),
  status: z.enum(STATUSES).optional(),
  notes: z.string().trim().optional(),
});

export const updateTestScoreSchema = z
  .object({
    testType: z.enum(TEST_TYPES).optional(),
    overall: z.number().nullable().optional(),
    listening: z.number().nullable().optional(),
    reading: z.number().nullable().optional(),
    writing: z.number().nullable().optional(),
    speaking: z.number().nullable().optional(),
    testDate: z.coerce.date().nullable().optional(),
    validUntil: z.coerce.date().nullable().optional(),
    trfRef: z.string().trim().optional(),
    status: z.enum(STATUSES).optional(),
    notes: z.string().trim().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'No fields to update' });

export const TestScoreTypes = TEST_TYPES;
export const TestScoreStatuses = STATUSES;
