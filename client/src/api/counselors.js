import { apiClient } from './client';

export const listCounselors = () => apiClient.get('/counselors').then((r) => r.data.data);
export const getCounselorStats = (id) => apiClient.get(`/counselors/${id}/stats`).then((r) => r.data.data);
export const createCounselor = (payload) => apiClient.post('/counselors', payload).then((r) => r.data.data);
export const updateCounselor = (id, payload) =>
  apiClient.patch(`/counselors/${id}`, payload).then((r) => r.data.data);
export const reassignLeads = (id, toCounselorId) =>
  apiClient.patch(`/counselors/${id}/reassign-leads`, { toCounselorId }).then((r) => r.data.data);

// Addendum, 2026-07-30 — self-service Agent/Partner accounts awaiting admin approval.
export const listPendingApprovals = () => apiClient.get('/counselors/pending').then((r) => r.data.data);
export const approveAccount = (id) => apiClient.patch(`/counselors/${id}/approve`).then((r) => r.data.data);
export const rejectAccount = (id) => apiClient.patch(`/counselors/${id}/reject`).then((r) => r.data.data);
