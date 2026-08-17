import { apiClient } from './client';

export const listApplications = (params) =>
  apiClient.get('/applications', { params }).then((r) => r.data.data);
export const getApplication = (id) => apiClient.get(`/applications/${id}`).then((r) => r.data.data);
export const createApplication = (payload) =>
  apiClient.post('/applications', payload).then((r) => r.data.data);
export const updateApplication = (id, payload) =>
  apiClient.patch(`/applications/${id}`, payload).then((r) => r.data.data);
