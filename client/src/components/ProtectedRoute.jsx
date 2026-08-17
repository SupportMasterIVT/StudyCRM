import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ allow, children }) {
  const { auth } = useAuth();
  if (!auth || !allow.includes(auth.type)) {
    const fallback = allow.length === 1 && allow[0] === 'student' ? '/student/login' : '/login';
    return <Navigate to={fallback} replace />;
  }
  return children;
}
