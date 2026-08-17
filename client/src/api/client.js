import axios from 'axios';

const STORAGE_KEY = 'studyatw_auth';
const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export const apiClient = axios.create({ baseURL: `${baseURL}/api` });

apiClient.interceptors.request.use((config) => {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    const { token } = JSON.parse(raw);
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// A 401 from these endpoints means "wrong credentials," a normal expected response
// the calling form's own catch block already handles inline (see StudentLogin.jsx/
// EmployeeLogin.jsx) — not "your existing session just died." Without this
// exclusion, a failed login attempt was being treated identically to a dead
// session: localStorage doesn't have a session yet to read a type from, so it fell
// back to 'employee' and hard-redirected (window.location.href, a full page
// reload) to /login even from the student login page, wiping out the inline error
// the form was about to show.
const LOGIN_ENDPOINTS = ['/auth/employee/login', '/auth/student/login'];

apiClient.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error.response?.status === 401 && !LOGIN_ENDPOINTS.includes(error.config?.url)) {
      const raw = localStorage.getItem(STORAGE_KEY);
      const type = raw ? JSON.parse(raw).type : 'employee';
      localStorage.removeItem(STORAGE_KEY);
      const loginPath = type === 'student' ? '/student/login' : '/login';
      if (window.location.pathname !== loginPath) {
        window.location.href = loginPath;
      }
    }
    return Promise.reject(error);
  }
);
