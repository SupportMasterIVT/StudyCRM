import { apiClient } from './client';

export const listTransactions = (params) =>
  apiClient.get('/transactions', { params }).then((r) => r.data.data);
export const getTransaction = (id) => apiClient.get(`/transactions/${id}`).then((r) => r.data.data);
export const createTransaction = (payload) =>
  apiClient.post('/transactions', payload).then((r) => r.data.data);
export const updateTransaction = (id, payload) =>
  apiClient.patch(`/transactions/${id}`, payload).then((r) => r.data.data);
export const getCashflowSummary = () =>
  apiClient.get('/transactions/summary').then((r) => r.data.data);
export const getPayoutSummary = () =>
  apiClient.get('/transactions/payout-summary').then((r) => r.data.data);
export const listCommissionRates = (params) =>
  apiClient.get('/transactions/commission-rates', { params }).then((r) => r.data.data);
export const listPayoutPayees = () =>
  apiClient.get('/transactions/payees').then((r) => r.data.data);
export const getRevenueBySource = () =>
  apiClient.get('/transactions/revenue-by-source').then((r) => r.data.data);
