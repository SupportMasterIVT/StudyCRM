import { apiClient } from './client';

export const listLeadDocuments = (leadId) =>
  apiClient.get(`/leads/${leadId}/documents`).then((r) => r.data.data);
export const uploadLeadDocument = (leadId, formData) =>
  apiClient
    .post(`/leads/${leadId}/documents`, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
    .then((r) => r.data.data);
export const updateLeadDocument = (leadId, docId, payload) =>
  apiClient.patch(`/leads/${leadId}/documents/${docId}`, payload).then((r) => r.data.data);
export const deleteLeadDocument = (leadId, docId) =>
  apiClient.delete(`/leads/${leadId}/documents/${docId}`).then((r) => r.data.data);
