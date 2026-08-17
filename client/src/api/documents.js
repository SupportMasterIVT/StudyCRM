import { apiClient } from './client';

export const listDocuments = (category) =>
  apiClient.get('/documents', { params: category ? { category } : undefined }).then((r) => r.data.data);

export const bulkUploadDocuments = (formData) =>
  apiClient
    .post('/documents/bulk', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
    .then((r) => r.data.data);

// Auth is a Bearer header, not a cookie, so a plain <a href> download can't carry it —
// fetch as a blob and trigger the save via a temporary object URL instead.
// Pass either { category } to download everything in a tab, or { ids } to download an
// explicit selection made in the UI.
export const bulkDownloadDocuments = async ({ category, ids } = {}) => {
  try {
    const params = category ? { category } : { ids: (ids || []).join(',') };
    const response = await apiClient.get('/documents/bulk-download', {
      params,
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.download = category ? `${category}.zip` : 'documents.zip';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    // Error responses still come back as a Blob (responseType is set for the whole
    // request) — parse it back to JSON so the caller gets the real API error message.
    if (err.response?.data instanceof Blob) {
      const text = await err.response.data.text();
      let message = 'Download failed';
      try {
        message = JSON.parse(text).error || message;
      } catch {
        // response wasn't JSON — keep the generic message
      }
      throw new Error(message);
    }
    throw err;
  }
};

export const uploadDocument = (formData) =>
  apiClient
    .post('/documents', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
    .then((r) => r.data.data);

export const replaceDocumentFile = (id, formData) =>
  apiClient
    .post(`/documents/${id}/replace`, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
    .then((r) => r.data.data);

export const updateDocumentMeta = (id, payload) =>
  apiClient.patch(`/documents/${id}`, payload).then((r) => r.data.data);

export const deleteDocument = (id) => apiClient.delete(`/documents/${id}`).then((r) => r.data.data);
