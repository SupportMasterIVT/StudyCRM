import PipelineStage from '../models/config/PipelineStage.js';
import CountryProcess from '../models/config/CountryProcess.js';
import DocumentRequirement from '../models/config/DocumentRequirement.js';
import ScoringFactor from '../models/config/ScoringFactor.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';

// The frontend's single source of truth for stage order, allowed transitions, and
// exit requirements — same PipelineStage config server/services/stageGate.js already
// gates on, so the UI can't silently drift from what the backend actually enforces
// (Chunk 11's own acceptance criterion).
export async function listPipelineStages(req, res) {
  const stages = await PipelineStage.find({ active: true })
    .sort({ order: 1 })
    .select('code name order allowedNextStages requiredFieldsToExit requiredDocsToExit terminal ownerRole');
  return ok(res, { stages });
}

// Chunk 15 — same purpose as listPipelineStages above: the frontend's read of the exact
// config countryProcessEngine.js resolves HRDA/Apostille from, so the Lead Detail
// "Country Process" section can render a country's real steps without a second copy of
// this data. Only `confirmed` rows — a `pending` one (there are none left after
// Q6/Q7/Q8's resolution, but the field stays meaningful for any future addition) falls
// back to the same "no country-specific process" path the engine itself uses.
export async function listCountryProcesses(req, res) {
  const countryProcesses = await CountryProcess.find({ active: true, decisionStatus: 'confirmed' })
    .sort({ country: 1 })
    .select('country region visaType hrdaRequirement apostilleRequirement steps');
  return ok(res, { countryProcesses });
}

export async function listDocumentRequirements(req, res) {
  const documentRequirements = await DocumentRequirement.find({ active: true })
    .sort({ country: 1, requiredAtStage: 1 })
    .select('documentCode name country category requiredAtStage mandatory hrdaRequirement apostilleRequirement notes decisionStatus');
  return ok(res, { documentRequirements });
}

// Chunk 24 — lets the Score Explanation UI show each factor's human-readable
// `condition` text next to its awarded points, the same config
// server/services/scoringEngine.js itself evaluates against — not a second copy.
export async function listScoringFactors(req, res) {
  const scoringFactors = await ScoringFactor.find({ active: true })
    .sort({ factorCode: 1 })
    .select('factorCode factor condition points maxPoints evaluationMode');
  return ok(res, { scoringFactors });
}

// Chunk 30 — Configuration Management. canEditConfig-gated (routes/config.js), unlike
// the read endpoints above: full rows (including inactive/pending, and every field —
// not the narrow .select() the app-consumption endpoints above use for their own
// specific purposes) so an admin can see and revive anything, not just what's "live"
// right now.
export async function listPipelineStagesAdmin(req, res) {
  const stages = await PipelineStage.find({}).sort({ order: 1 });
  return ok(res, { stages });
}

export async function listCountryProcessesAdmin(req, res) {
  const countryProcesses = await CountryProcess.find({}).sort({ country: 1 });
  return ok(res, { countryProcesses });
}

export async function listDocumentRequirementsAdmin(req, res) {
  const documentRequirements = await DocumentRequirement.find({}).sort({ country: 1, requiredAtStage: 1 });
  return ok(res, { documentRequirements });
}

export async function listScoringFactorsAdmin(req, res) {
  const scoringFactors = await ScoringFactor.find({}).sort({ factorCode: 1 });
  return ok(res, { scoringFactors });
}

// Only the whitelisted fields the request validator already restricted reach here —
// code/order/name/terminal/ownerRole etc. stay untouched no matter what's in req.body,
// since the schema itself never lets them through.
export async function updatePipelineStage(req, res, next) {
  const stage = await PipelineStage.findById(req.params.id);
  if (!stage) return next(new ApiError(404, 'Pipeline stage not found'));
  Object.assign(stage, req.body);
  await stage.save();
  return ok(res, { stage });
}

export async function updateCountryProcess(req, res, next) {
  const countryProcess = await CountryProcess.findById(req.params.id);
  if (!countryProcess) return next(new ApiError(404, 'Country process not found'));
  Object.assign(countryProcess, req.body);
  await countryProcess.save();
  return ok(res, { countryProcess });
}

export async function updateDocumentRequirement(req, res, next) {
  const documentRequirement = await DocumentRequirement.findById(req.params.id);
  if (!documentRequirement) return next(new ApiError(404, 'Document requirement not found'));
  Object.assign(documentRequirement, req.body);
  await documentRequirement.save();
  return ok(res, { documentRequirement });
}

export async function updateScoringFactorConfig(req, res, next) {
  const scoringFactor = await ScoringFactor.findById(req.params.id);
  if (!scoringFactor) return next(new ApiError(404, 'Scoring factor not found'));
  Object.assign(scoringFactor, req.body);
  await scoringFactor.save();
  return ok(res, { scoringFactor });
}
