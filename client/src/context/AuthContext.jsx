import { createContext, useCallback, useContext, useState } from 'react';

const STORAGE_KEY = 'studyatw_auth';
const AuthContext = createContext(null);

function readStored() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// `auth.type` ('employee' | 'student') is the single source of truth for which of the
// two separate login systems (01_PROJECT_OVERVIEW.md) the current session belongs to.
export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(readStored);

  const login = useCallback((type, { token, user }) => {
    const next = { type, token, user };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setAuth(next);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setAuth(null);
  }, []);

  return <AuthContext.Provider value={{ auth, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
