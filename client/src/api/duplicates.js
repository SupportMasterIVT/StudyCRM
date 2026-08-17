import { apiClient } from './client';

export const listDuplicateQueue = () => apiClient.get('/duplicates').then((r) => r.data.data);
export const compareMerge = (idA, idB) =>
  apiClient.get(`/duplicates/compare/${idA}/${idB}`).then((r) => r.data.data);
export const mergeLeads = (leadIdA, leadIdB, resolutions) =>
  apiClient.post('/duplicates/merge', { leadIdA, leadIdB, resolutions }).then((r) => r.data.data);
export const resolveDuplicate = (id) => apiClient.post(`/duplicates/${id}/resolve`).then((r) => r.data.data);
