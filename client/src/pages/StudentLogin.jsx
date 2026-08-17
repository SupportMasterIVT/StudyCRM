import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { studentLogin } from '../api/auth';
import { useAuth } from '../context/AuthContext';
import Wordmark from '../components/Wordmark';

export default function StudentLogin() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setNeedsVerification(false);
    setLoading(true);
    try {
      const data = await studentLogin(email, password);
      login('student', data);
      navigate('/student');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed');
      setNeedsVerification(err.response?.data?.data?.code === 'EMAIL_NOT_VERIFIED');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-screen">
      <form onSubmit={handleSubmit} className="login-box">
        <Wordmark variant="login" />
        <p className="sub">Student portal login</p>

        {error && (
          <p className="mb-4 rounded px-3 py-2 text-sm" style={{ background: 'rgba(220,38,38,.15)', color: '#FCA5A5' }}>
            {error}
            {needsVerification && (
              <>
                {' '}
                <Link to="/student/verify-email" state={{ email }} style={{ color: '#FCA5A5', fontWeight: 600, textDecoration: 'underline' }}>
                  Verify now
                </Link>
              </>
            )}
          </p>
        )}

        <div className="login-field">
          <label>Email</label>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="login-field">
          <label>Password</label>
          <input type="password" required placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>

        <button type="submit" className="login-btn" disabled={loading}>
          {loading ? 'Signing in…' : 'Sign In'}
        </button>

        <p className="mt-4 text-center text-sm" style={{ color: 'rgba(255,255,255,.5)' }}>
          New here?{' '}
          <Link to="/student/register" style={{ color: 'white', fontWeight: 500 }}>
            Create an account
          </Link>
        </p>
      </form>
    </div>
  );
}
