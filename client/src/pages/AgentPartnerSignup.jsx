import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { agentPartnerSignup } from '../api/auth';
import Wordmark from '../components/Wordmark';

// Addendum, 2026-07-30 — self-service signup for Agent (third-party admissions) and
// Partner (official partners — coaching/TOEFL centres etc.) accounts. The account sits
// in `pending_approval` until an admin reviews it (Pending Approvals screen); there is
// no immediate login after this form, by design.
export default function AgentPartnerSignup() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '', role: 'agent', orgName: '' });
  const [error, setError] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await agentPartnerSignup(form);
      setSubmitted(true);
    } catch (err) {
      setError(err.response?.data?.error || 'Signup failed');
    } finally {
      setLoading(false);
    }
  }

  if (submitted) {
    return (
      <div className="login-screen">
        <div className="login-box">
          <Wordmark variant="login" />
          <p className="sub">Signup received</p>
          <p className="text-sm mb-4" style={{ color: 'var(--fg-muted)' }}>
            An admin will review and approve your account before you can log in. You'll be
            notified once it's approved — try logging in again after that.
          </p>
          <button type="button" className="login-btn" onClick={() => navigate('/login')}>
            Back to Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="login-screen">
      <form onSubmit={handleSubmit} className="login-box">
        <Wordmark variant="login" />
        <p className="sub">Agent / Partner signup</p>

        {error && (
          <p className="mb-4 rounded px-3 py-2 text-sm" style={{ background: 'rgba(220,38,38,.15)', color: '#FCA5A5' }}>
            {error}
          </p>
        )}

        <div className="login-field">
          <label>I am a</label>
          <select className="form-select" value={form.role} onChange={set('role')}>
            <option value="agent">Agent (third-party admissions)</option>
            <option value="partner">Partner (coaching / TOEFL centre etc.)</option>
          </select>
        </div>
        <div className="login-field">
          <label>Organization / Business Name</label>
          <input required placeholder="e.g. Acme Overseas Admissions" value={form.orgName} onChange={set('orgName')} />
        </div>
        <div className="login-field">
          <label>Your Name</label>
          <input required value={form.name} onChange={set('name')} />
        </div>
        <div className="login-field">
          <label>Email</label>
          <input type="email" required value={form.email} onChange={set('email')} />
        </div>
        <div className="login-field">
          <label>Phone</label>
          <input value={form.phone} onChange={set('phone')} />
        </div>
        <div className="login-field">
          <label>Password</label>
          <input type="password" required minLength={8} placeholder="At least 8 characters" value={form.password} onChange={set('password')} />
        </div>

        <button type="submit" className="login-btn" disabled={loading}>
          {loading ? 'Submitting…' : 'Submit for Approval'}
        </button>
        <p className="text-sm mt-3" style={{ textAlign: 'center' }}>
          <Link to="/login">Back to Login</Link>
        </p>
      </form>
    </div>
  );
}
