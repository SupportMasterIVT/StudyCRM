import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import {
  listPipelineStages,
  listCountryProcesses,
  listDocumentRequirements,
  listScoringFactors,
  listPipelineStagesAdmin,
  listCountryProcessesAdmin,
  listDocumentRequirementsAdmin,
  listScoringFactorsAdmin,
  updatePipelineStage,
  updateCountryProcess,
  updateDocumentRequirement,
  updateScoringFactorConfig,
} from '../controllers/configController.js';
import { listAlertRules, updateAlertRule } from '../controllers/alertRuleController.js';
import {
  updatePipelineStageSchema,
  updateCountryProcessSchema,
  updateDocumentRequirementSchema,
  updateScoringFactorConfigSchema,
  updateAlertRuleSchema,
} from '../utils/validators/configValidators.js';

const router = Router();

router.use(requireAuth(['employee']));

router.get('/pipeline-stages', asyncHandler(listPipelineStages));
router.get('/country-processes', asyncHandler(listCountryProcesses));
router.get('/document-requirements', asyncHandler(listDocumentRequirements));
router.get('/scoring-factors', asyncHandler(listScoringFactors));

// Chunk 30 — Configuration Management. Admin reads (full rows, including inactive/
// pending) and every write below are canEditConfig-gated, same convention as
// commTemplates.js's own PATCH gating.
router.get('/admin/pipeline-stages', requirePermission('canEditConfig'), asyncHandler(listPipelineStagesAdmin));
router.get('/admin/country-processes', requirePermission('canEditConfig'), asyncHandler(listCountryProcessesAdmin));
router.get('/admin/document-requirements', requirePermission('canEditConfig'), asyncHandler(listDocumentRequirementsAdmin));
router.get('/admin/scoring-factors', requirePermission('canEditConfig'), asyncHandler(listScoringFactorsAdmin));
router.get('/admin/alert-rules', requirePermission('canEditConfig'), asyncHandler(listAlertRules));

router.patch('/pipeline-stages/:id', requirePermission('canEditConfig'), validate(updatePipelineStageSchema), asyncHandler(updatePipelineStage));
router.patch('/country-processes/:id', requirePermission('canEditConfig'), validate(updateCountryProcessSchema), asyncHandler(updateCountryProcess));
router.patch('/document-requirements/:id', requirePermission('canEditConfig'), validate(updateDocumentRequirementSchema), asyncHandler(updateDocumentRequirement));
router.patch('/scoring-factors/:id', requirePermission('canEditConfig'), validate(updateScoringFactorConfigSchema), asyncHandler(updateScoringFactorConfig));
router.patch('/alert-rules/:id', requirePermission('canEditConfig'), validate(updateAlertRuleSchema), asyncHandler(updateAlertRule));

export default router;
