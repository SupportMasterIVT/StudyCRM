import { apiClient } from './client';

// Chunk 29 — every export triggers a real file download (blob response), not a JSON
// payload the caller has to convert client-side.
async function downloadFile(path, params, filenameFallback) {
  const res = await apiClient.get(path, { params, responseType: 'blob' });
  const disposition = res.headers['content-disposition'] || '';
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match ? match[1] : filenameFallback;

  const url = window.URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export const exportLeads = (params) => downloadFile('/exports/leads', params, 'leads-export.csv');
export const exportCounselorPerformance = (params) =>
  downloadFile('/exports/counselor-performance', params, 'counselor-performance-export.csv');
export const exportApplications = (params) => downloadFile('/exports/applications', params, 'applications-export.csv');
export const exportRevenue = (params) => downloadFile('/exports/revenue', params, 'revenue-export.csv');
