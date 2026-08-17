import { apiClient } from './client';

export const listCustomCities = (state) =>
  apiClient.get('/locations/cities', { params: { state } }).then((r) => r.data.data);
export const addCustomCity = (state, city) =>
  apiClient.post('/locations/cities', { state, city }).then((r) => r.data.data);
