import { apiClient } from './client';

export const listLeads = (params) => apiClient.get('/leads', { params }).then((r) => r.data.data);
export const listChurnedLeads = (params) => apiClient.get('/leads/churned', { params }).then((r) => r.data.data);
export const getWorkspace = () => apiClient.get('/leads/workspace').then((r) => r.data.data);
export const getLeadStats = () => apiClient.get('/leads/stats').then((r) => r.data.data);
export const getLead = (id) => apiClient.get(`/leads/${id}`).then((r) => r.data.data);
export const getLeadChecklist = (id) => apiClient.get(`/leads/${id}/checklist`).then((r) => r.data.data);
export const getTrackerMatches = (id) => apiClient.get(`/leads/${id}/tracker-matches`).then((r) => r.data.data);
export const createLead = (payload) => apiClient.post('/leads', payload).then((r) => r.data.data);
export const checkLeadDuplicate = (payload) =>
  apiClient.post('/leads/check-duplicate', payload).then((r) => r.data.data);
export const updateLead = (id, payload) => apiClient.patch(`/leads/${id}`, payload).then((r) => r.data.data);
export const listFollowUps = (id) => apiClient.get(`/leads/${id}/followups`).then((r) => r.data.data);
export const createFollowUp = (id, payload) =>
  apiClient.post(`/leads/${id}/followups`, payload).then((r) => r.data.data);

export const previewLeadImport = (formData) =>
  apiClient.post('/leads/import/preview', formData, { headers: { 'Content-Type': 'multipart/form-data' } }).then((r) => r.data.data);
export const commitLeadImport = (rows) =>
  apiClient.post('/leads/import/commit', { rows }).then((r) => r.data.data);
