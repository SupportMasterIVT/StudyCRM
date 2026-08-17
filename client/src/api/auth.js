import { apiClient } from './client';

export const employeeLogin = (email, password) =>
  apiClient.post('/auth/employee/login', { email, password }).then((r) => r.data.data);

export const studentLogin = (email, password) =>
  apiClient.post('/auth/student/login', { email, password }).then((r) => r.data.data);

export const studentRegister = (payload) =>
  apiClient.post('/auth/student/register', payload).then((r) => r.data.data);

export const verifyStudentEmail = (email, code) =>
  apiClient.post('/auth/student/verify-email', { email, code }).then((r) => r.data.data);

export const resendStudentOtp = (email) =>
  apiClient.post('/auth/student/resend-otp', { email }).then((r) => r.data.data);

// Addendum, 2026-07-30 — self-service Agent/Partner signup, starts pending_approval.
export const agentPartnerSignup = (payload) =>
  apiClient.post('/auth/agent-partner/signup', payload).then((r) => r.data.data);

export const fetchMe = () => apiClient.get('/auth/me').then((r) => r.data.data);
