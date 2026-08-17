import { apiClient } from './client';

export const listTestScores = (params) =>
  apiClient.get('/testScores', { params }).then((r) => r.data.data);
export const getTestScore = (id) => apiClient.get(`/testScores/${id}`).then((r) => r.data.data);
export const createTestScore = (payload) =>
  apiClient.post('/testScores', payload).then((r) => r.data.data);
export const updateTestScore = (id, payload) =>
  apiClient.patch(`/testScores/${id}`, payload).then((r) => r.data.data);
