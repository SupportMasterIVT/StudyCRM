import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { employeeLogin } from '../api/auth';
import { useAuth } from '../context/AuthContext';
import Wordmark from '../components/Wordmark';

export default function EmployeeLogin() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await employeeLogin(email, password);
      login('employee', data);
      // A role without canOwnLeads and canSeeAll (Agent, Partner) has no Dashboard nav
      // item (Layout.jsx's isSelfScopedOnly) — landing them there anyway would be an
      // orphan page reachable only right after login.
      const isSelfScopedOnly = !data.user?.canOwnLeads && !data.user?.canSeeAll;
      navigate(isSelfScopedOnly ? '/leads' : '/');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-screen">
      <form onSubmit={handleSubmit} className="login-box">
        <Wordmark variant="login" />
        <p className="sub">Counselor / admin login</p>

        {error && (
          <p className="mb-4 rounded px-3 py-2 text-sm" style={{ background: 'rgba(220,38,38,.15)', color: '#FCA5A5' }}>
            {error}
          </p>
        )}

        <div className="login-field">
          <label>Email</label>
          <input type="email" required placeholder="example@studyatw.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="login-field">
          <label>Password</label>
          <input type="password" required placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>

        <button type="submit" className="login-btn" disabled={loading}>
          {loading ? 'Signing in…' : 'Sign In'}
        </button>
        <p className="text-sm mt-3" style={{ textAlign: 'center' }}>
          Third-party Agent or Partner? <Link to="/signup/agent-partner">Sign up here</Link>
        </p>
      </form>
    </div>
  );
}
