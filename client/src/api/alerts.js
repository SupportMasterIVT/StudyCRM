import { apiClient } from './client';

export const listAlerts = (params) => apiClient.get('/alerts', { params }).then((r) => r.data.data);
export const resolveAlert = (id) => apiClient.patch(`/alerts/${id}/resolve`).then((r) => r.data.data);
export const runAlertJobs = (code) => apiClient.post('/alerts/run-jobs', code ? { code } : {}).then((r) => r.data.data);
