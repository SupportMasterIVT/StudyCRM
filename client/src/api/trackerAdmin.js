import { apiClient } from './client';

// Same preview/commit shape as leads.js's bulk import functions, pointed at the
// tracker-programmes proxy routes instead.
export const previewProgrammeImport = (formData) =>
  apiClient
    .post('/config/tracker-programmes/import/preview', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
    .then((r) => r.data.data);

export const commitProgrammeImport = (rows) =>
  apiClient.post('/config/tracker-programmes/import/commit', { rows }).then((r) => r.data.data);

// Same blob-download pattern as exports.js's downloadFile — auth is a Bearer header,
// not a cookie, so a plain <a href> can't carry it.
export async function downloadProgrammeImportTemplate() {
  const res = await apiClient.get('/config/tracker-programmes/import/template', { responseType: 'blob' });
  const url = window.URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'university-import-template.xlsx';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}
