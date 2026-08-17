import { apiClient } from './client';
export const listCommTemplates = (params) => apiClient.get('/comm-templates', { params }).then((r) => r.data.data);
export const updateCommTemplate = (id, payload) => apiClient.patch(`/comm-templates/${id}`, payload).then((r) => r.data.data);
export const previewCommTemplate = (id, payload) => apiClient.post(`/comm-templates/${id}/preview`, payload).then((r) => r.data.data);
export const sendCommTemplate = (id, payload) => apiClient.post(`/comm-templates/${id}/send`, payload).then((r) => r.data.data);
