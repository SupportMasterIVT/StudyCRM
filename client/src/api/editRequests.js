import { apiClient } from './client';

// Addendum, 2026-07-30 — the LeadEditRequest ticket workflow (Agent/Partner request a
// correction instead of editing a lead directly).
export const createEditRequest = (leadId, payload) =>
  apiClient.post(`/leads/${leadId}/edit-requests`, payload).then((r) => r.data.data);

export const listEditRequests = (status = 'pending') =>
  apiClient.get('/edit-requests', { params: { status } }).then((r) => r.data.data);

export const approveEditRequest = (id, payload = {}) =>
  apiClient.patch(`/edit-requests/${id}/approve`, payload).then((r) => r.data.data);

export const rejectEditRequest = (id, payload = {}) =>
  apiClient.patch(`/edit-requests/${id}/reject`, payload).then((r) => r.data.data);
