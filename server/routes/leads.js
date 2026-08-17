import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import {
  createLeadSchema,
  updateLeadSchema,
  createFollowUpSchema,
  previewDuplicateSchema,
} from '../utils/validators/leadValidators.js';
import { uploadLeadDocumentSchema, updateLeadDocumentSchema } from '../utils/validators/leadDocumentValidators.js';
import { createEditRequestSchema } from '../utils/validators/leadEditRequestValidators.js';
import { createEditRequest } from '../controllers/leadEditRequestController.js';
import {
  listLeads,
  getLeadStats,
  getLead,
  getLeadChecklist,
  getTrackerMatches,
  previewLeadDuplicate,
  createLead,
  updateLead,
  deleteLead,
  listFollowUps,
  createFollowUp,
  getChurnedLeads,
  getWorkspace,
} from '../controllers/leadController.js';
import { previewImport, commitImport } from '../controllers/leadImportController.js';
import {
  listLeadDocuments,
  uploadLeadDocument,
  updateLeadDocument,
  deleteLeadDocument,
} from '../controllers/leadDocumentController.js';

const router = Router();

router.use(requireAuth(['employee']));

router.get('/', asyncHandler(listLeads));
router.post('/', validate(createLeadSchema), asyncHandler(createLead));
router.post('/check-duplicate', validate(previewDuplicateSchema), asyncHandler(previewLeadDuplicate));
// Must come before /:id so Express doesn't treat "stats"/"import"/"churned"/"workspace"
// as a lead id.
router.get('/stats', asyncHandler(getLeadStats));
router.get('/churned', asyncHandler(getChurnedLeads));
router.get('/workspace', asyncHandler(getWorkspace));
router.post('/import/preview', requirePermission('canEditConfig'), upload.single('file'), asyncHandler(previewImport));
router.post('/import/commit', requirePermission('canEditConfig'), asyncHandler(commitImport));
router.get('/:id', asyncHandler(getLead));
router.get('/:id/checklist', asyncHandler(getLeadChecklist));
router.get('/:id/tracker-matches', asyncHandler(getTrackerMatches));
router.patch('/:id', validate(updateLeadSchema), asyncHandler(updateLead));
router.delete('/:id', asyncHandler(deleteLead));

router.get('/:id/followups', asyncHandler(listFollowUps));
router.post('/:id/followups', validate(createFollowUpSchema), asyncHandler(createFollowUp));

// Restricted to roles without canOwnLeads in practice (createEditRequest itself checks
// the flag) — the "raise a ticket instead of editing directly" workflow, addendum
// 2026-07-30.
router.post('/:id/edit-requests', validate(createEditRequestSchema), asyncHandler(createEditRequest));

router.get('/:id/documents', asyncHandler(listLeadDocuments));
router.post(
  '/:id/documents',
  upload.single('file'),
  validate(uploadLeadDocumentSchema),
  asyncHandler(uploadLeadDocument)
);
router.patch('/:id/documents/:docId', validate(updateLeadDocumentSchema), asyncHandler(updateLeadDocument));
router.delete('/:id/documents/:docId', asyncHandler(deleteLeadDocument));

export default router;
