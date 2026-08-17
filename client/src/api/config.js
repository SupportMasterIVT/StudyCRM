import { apiClient } from './client';

export const listPipelineStages = () =>
  apiClient.get('/config/pipeline-stages').then((r) => r.data.data);
export const listCountryProcesses = () =>
  apiClient.get('/config/country-processes').then((r) => r.data.data);
export const listScoringFactors = () =>
  apiClient.get('/config/scoring-factors').then((r) => r.data.data);

// Chunk 30 — Configuration Management (canEditConfig-gated admin reads + writes).
export const listPipelineStagesAdmin = () =>
  apiClient.get('/config/admin/pipeline-stages').then((r) => r.data.data);
export const listCountryProcessesAdmin = () =>
  apiClient.get('/config/admin/country-processes').then((r) => r.data.data);
export const listDocumentRequirementsAdmin = () =>
  apiClient.get('/config/admin/document-requirements').then((r) => r.data.data);
export const listScoringFactorsAdmin = () =>
  apiClient.get('/config/admin/scoring-factors').then((r) => r.data.data);
export const listAlertRules = () =>
  apiClient.get('/config/admin/alert-rules').then((r) => r.data.data);

export const updatePipelineStage = (id, payload) =>
  apiClient.patch(`/config/pipeline-stages/${id}`, payload).then((r) => r.data.data);
export const updateCountryProcess = (id, payload) =>
  apiClient.patch(`/config/country-processes/${id}`, payload).then((r) => r.data.data);
export const updateDocumentRequirement = (id, payload) =>
  apiClient.patch(`/config/document-requirements/${id}`, payload).then((r) => r.data.data);
export const updateScoringFactorConfig = (id, payload) =>
  apiClient.patch(`/config/scoring-factors/${id}`, payload).then((r) => r.data.data);
export const updateAlertRule = (id, payload) =>
  apiClient.patch(`/config/alert-rules/${id}`, payload).then((r) => r.data.data);
