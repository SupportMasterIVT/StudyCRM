import { z } from 'zod';
import { LeadStatuses } from '../../models/Lead.js';

// Chunk 30 — mirrored from server/services/stageGate.js's own FIELD_CHECKS/
// ASYNC_FIELD_CHECKS keys. An admin picking a value outside this list would silently
// hit stageGate.js's own "unrecognized key -> fail closed" behavior, blocking a stage
// forever with no visible reason — validated here instead, with a clear 400.
const VALID_REQUIRED_FIELD_KEYS = [
  'assignedTo', 'nextAction', 'targetCountry1', 'targetCourseLevel', 'highestQualification',
  'passingYear', 'budgetRange', 'targetIntake', 'shortlist', 'depositProof', 'visaForm',
  'financials', 'visaReceipt', 'visaResult', 'travelPlan', 'housingPlan', 'forexPlan',
  'enrollmentConfirmation', 'lostReason', 'duplicateOfLeadId', 'submittedApplication', 'offerOnFile',
];

export const updatePipelineStageSchema = z
  .object({
    maxDays: z.number().min(0).optional(),
    slaAlertDays: z.number().min(0).optional(),
    allowedNextStages: z.array(z.enum(LeadStatuses)).optional(),
    requiredFieldsToExit: z.array(z.enum(VALID_REQUIRED_FIELD_KEYS)).optional(),
    requiredDocsToExit: z.array(z.string().trim()).optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'No fields to update' });

export const updateCountryProcessSchema = z
  .object({
    hrdaRequirement: z.enum(['Yes', 'No', 'Sometimes']).optional(),
    apostilleRequirement: z.enum(['Yes', 'No', 'Sometimes']).optional(),
    decisionStatus: z.enum(['confirmed', 'pending']).optional(),
    decisionNote: z.string().trim().optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'No fields to update' });

export const updateDocumentRequirementSchema = z
  .object({
    mandatory: z.enum(['Yes', 'No', 'Often', 'Conditional']).optional(),
    hrdaRequirement: z.enum(['Yes', 'No', 'Country-dep']).optional(),
    apostilleRequirement: z.enum(['Yes', 'No', 'Country-dep']).optional(),
    decisionStatus: z.enum(['confirmed', 'pending']).optional(),
    decisionNote: z.string().trim().optional(),
    notes: z.string().trim().optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'No fields to update' });

export const updateScoringFactorConfigSchema = z
  .object({
    points: z.number().optional(),
    maxPoints: z.number().nullable().optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'No fields to update' });

export const updateAlertRuleSchema = z
  .object({
    severity: z.enum(['Critical', 'High', 'Medium', 'Low']).optional(),
    notify: z.array(z.string().trim()).optional(),
    decisionStatus: z.enum(['confirmed', 'pending']).optional(),
    decisionNote: z.string().trim().optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'No fields to update' });

export const ValidRequiredFieldKeys = VALID_REQUIRED_FIELD_KEYS;
