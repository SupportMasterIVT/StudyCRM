import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import {
  uploadDocumentSchema,
  bulkUploadDocumentSchema,
  updateDocumentMetaSchema,
} from '../utils/validators/documentValidators.js';
import {
  listDocuments,
  uploadDocument,
  bulkUploadDocuments,
  bulkDownloadDocuments,
  replaceDocumentFile,
  updateDocumentMeta,
  deleteDocument,
} from '../controllers/documentController.js';

const router = Router();

// Both employees and students can list/view the library; upload/replace/delete are
// employee-only (01_PROJECT_OVERVIEW.md: "Employees can upload, replace, and organize").
router.get('/', requireAuth(['employee', 'student']), asyncHandler(listDocuments));

// Placed before '/:id' routes so 'bulk' and 'bulk-download' never get swallowed as an :id.
router.get('/bulk-download', requireAuth(['employee', 'student']), asyncHandler(bulkDownloadDocuments));

router.post(
  '/',
  requireAuth(['employee']),
  upload.single('file'),
  validate(uploadDocumentSchema),
  asyncHandler(uploadDocument)
);
router.post(
  '/bulk',
  requireAuth(['employee']),
  upload.array('files', 20),
  validate(bulkUploadDocumentSchema),
  asyncHandler(bulkUploadDocuments)
);
router.post('/:id/replace', requireAuth(['employee']), upload.single('file'), asyncHandler(replaceDocumentFile));
router.patch(
  '/:id',
  requireAuth(['employee']),
  validate(updateDocumentMetaSchema),
  asyncHandler(updateDocumentMeta)
);
router.delete('/:id', requireAuth(['employee']), asyncHandler(deleteDocument));

export default router;
