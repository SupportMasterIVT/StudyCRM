import { apiClient } from './client';

export const getReportsOverview = (params) => apiClient.get('/reports/overview', { params }).then((r) => r.data.data);
export const getAdminDashboard = () => apiClient.get('/reports/admin-dashboard').then((r) => r.data.data);
