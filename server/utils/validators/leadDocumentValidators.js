import { z } from 'zod';
import { LeadDocumentStatuses, LeadDocumentLifecycleStatuses } from '../../models/LeadDocument.js';

const statusEnum = z.enum(LeadDocumentStatuses);
const lifecycleStatusEnum = z.enum(LeadDocumentLifecycleStatuses);

// Multipart form fields arrive as strings alongside req.file, same as uploadDocumentSchema.
// `name` becomes optional when uploading against an existing requirement instance
// (leadDocumentId) — that row already has a name from DocumentRequirement.
export const uploadLeadDocumentSchema = z
  .object({
    name: z.string().trim().min(1).optional(),
    apostilleStatus: statusEnum.optional(),
    hrdaStatus: statusEnum.optional(),
    leadDocumentId: z.string().trim().optional(),
  })
  .refine((data) => data.leadDocumentId || (data.name && data.name.length > 0), {
    message: 'name is required for an ad hoc upload (or pass leadDocumentId to fill an existing requirement)',
    path: ['name'],
  });

export const updateLeadDocumentSchema = z
  .object({
    name: z.string().trim().min(1).optional(),
    apostilleStatus: statusEnum.optional(),
    hrdaStatus: statusEnum.optional(),
    // Chunk 16 — the document's own lifecycle, independent of attestation progress.
    status: lifecycleStatusEnum.optional(),
    rejectionReason: z.string().trim().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'No fields to update' })
  .refine((data) => data.status !== 'Rejected' || !!data.rejectionReason, {
    message: 'rejectionReason is required when rejecting a document',
    path: ['rejectionReason'],
  });
