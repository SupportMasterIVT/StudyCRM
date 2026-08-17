import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import {
  previewProgrammeImport,
  commitProgrammeImport,
  downloadProgrammeImportTemplate,
} from '../controllers/trackerProgrammeImportController.js';

const router = Router();

router.use(requireAuth(['employee']));

router.get('/import/template', requirePermission('canEditConfig'), downloadProgrammeImportTemplate);
router.post('/import/preview', requirePermission('canEditConfig'), upload.single('file'), asyncHandler(previewProgrammeImport));
router.post('/import/commit', requirePermission('canEditConfig'), asyncHandler(commitProgrammeImport));

export default router;
