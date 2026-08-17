import { apiClient } from './client';

export const listReferrals = (params) =>
  apiClient.get('/referrals', { params }).then((r) => r.data.data);
export const getReferral = (id) => apiClient.get(`/referrals/${id}`).then((r) => r.data.data);
export const createReferral = (payload) =>
  apiClient.post('/referrals', payload).then((r) => r.data.data);
export const updateReferral = (id, payload) =>
  apiClient.patch(`/referrals/${id}`, payload).then((r) => r.data.data);
export const getReferralKPIs = () =>
  apiClient.get('/referrals/kpis').then((r) => r.data.data);
