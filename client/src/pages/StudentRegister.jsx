import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { studentRegister } from '../api/auth';
import Wordmark from '../components/Wordmark';

export default function StudentRegister() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    consentDataProcessing: false,
    consentMarketing: false,
  });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  function update(field) {
    return (e) => {
      const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      setForm((f) => ({ ...f, [field]: value }));
    };
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await studentRegister(form);
      navigate('/student/verify-email', { state: { email: data.email } });
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-screen">
      <form onSubmit={handleSubmit} className="login-box">
        <Wordmark variant="login" />
        <p className="sub">Create your account to access brochures and resources</p>

        {error && (
          <p className="mb-4 rounded px-3 py-2 text-sm" style={{ background: 'rgba(220,38,38,.15)', color: '#FCA5A5' }}>
            {error}
          </p>
        )}

        <div className="login-field">
          <label>Full name</label>
          <input required value={form.name} onChange={update('name')} />
        </div>
        <div className="login-field">
          <label>Email</label>
          <input type="email" required value={form.email} onChange={update('email')} />
        </div>
        <div className="login-field">
          <label>Phone</label>
          <input value={form.phone} onChange={update('phone')} />
        </div>
        <div className="login-field">
          <label>Password</label>
          <input type="password" required minLength={8} value={form.password} onChange={update('password')} />
        </div>

        <label className="flex items-center gap-2 text-sm mb-3" style={{ color: 'rgba(255,255,255,.85)' }}>
          <input type="checkbox" required checked={form.consentDataProcessing} onChange={update('consentDataProcessing')} />
          I agree to the data-processing privacy notice
        </label>
        <label className="flex items-center gap-2 text-sm mb-4" style={{ color: 'rgba(255,255,255,.85)' }}>
          <input type="checkbox" required checked={form.consentMarketing} onChange={update('consentMarketing')} />
          I agree to receive updates and offers
        </label>

        <button type="submit" className="login-btn" disabled={loading}>
          {loading ? 'Creating account…' : 'Create account'}
        </button>

        <p className="mt-4 text-center text-sm" style={{ color: 'rgba(255,255,255,.5)' }}>
          Already have an account?{' '}
          <Link to="/student/login" style={{ color: 'white', fontWeight: 500 }}>
            Sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
