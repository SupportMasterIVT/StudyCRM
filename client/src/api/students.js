import { apiClient } from './client';

export const getMyDashboard = () => apiClient.get('/students/me/dashboard').then((r) => r.data.data);

// Chunk 30a — admin Student Management (canSeeAll-gated).
export const listStudents = () => apiClient.get('/students').then((r) => r.data.data);
export const updateStudentStatus = (id, isActive) =>
  apiClient.patch(`/students/${id}`, { isActive }).then((r) => r.data.data);

// Chunk 31 — self-service profile, consent, and password management.
export const getMyProfile = () => apiClient.get('/students/me/profile').then((r) => r.data.data);
export const updateMyProfile = (fields) => apiClient.patch('/students/me/profile', fields).then((r) => r.data.data);
export const getMyConsentHistory = () => apiClient.get('/students/me/consent-history').then((r) => r.data.data);
export const updateMyConsent = (fields) => apiClient.patch('/students/me/consent', fields).then((r) => r.data.data);
export const changeMyPassword = (currentPassword, newPassword) =>
  apiClient.patch('/students/me/password', { currentPassword, newPassword }).then((r) => r.data.data);

// Chunk 32 — read-only application status and activity summary.
export const getMyApplications = () => apiClient.get('/students/me/applications').then((r) => r.data.data);
export const getMyActivity = () => apiClient.get('/students/me/activity').then((r) => r.data.data);

// Chunk 33 — student's own application documents (LeadDocument), distinct from the
// shared brochure library in api/documents.js.
export const getMyDocuments = () => apiClient.get('/students/me/documents').then((r) => r.data.data);
export const uploadMyDocument = (formData) =>
  apiClient
    .post('/students/me/documents', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
    .then((r) => r.data.data);
