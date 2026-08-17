import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { verifyStudentEmail, resendStudentOtp } from '../api/auth';
import { useAuth } from '../context/AuthContext';
import Wordmark from '../components/Wordmark';

const RESEND_COOLDOWN_SECONDS = 60;

export default function StudentVerifyEmail() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email || '');
  const [code, setCode] = useState('');
  const [error, setError] = useState(null);
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  async function handleVerify(e) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const data = await verifyStudentEmail(email, code);
      login('student', data);
      navigate('/student');
    } catch (err) {
      setError(err.response?.data?.error || 'Verification failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    setError(null);
    setInfo(null);
    try {
      const data = await resendStudentOtp(email);
      setInfo(data.alreadyVerified ? 'This email is already verified — try signing in.' : 'A new code has been sent.');
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      const timer = setInterval(() => {
        setResendCooldown((s) => {
          if (s <= 1) {
            clearInterval(timer);
            return 0;
          }
          return s - 1;
        });
      }, 1000);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not resend the code');
    }
  }

  return (
    <div className="login-screen">
      <form onSubmit={handleVerify} className="login-box">
        <Wordmark variant="login" />
        <p className="sub">Enter the 6-digit code we emailed you to finish creating your account</p>

        {error && (
          <p className="mb-4 rounded px-3 py-2 text-sm" style={{ background: 'rgba(220,38,38,.15)', color: '#FCA5A5' }}>
            {error}
          </p>
        )}
        {info && (
          <p className="mb-4 rounded px-3 py-2 text-sm" style={{ background: 'rgba(5,150,105,.15)', color: '#6EE7B7' }}>
            {info}
          </p>
        )}

        <div className="login-field">
          <label>Email</label>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="login-field">
          <label>Verification code</label>
          <input
            required
            inputMode="numeric"
            maxLength={6}
            placeholder="123456"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
        </div>

        <button type="submit" className="login-btn" disabled={loading || code.length !== 6}>
          {loading ? 'Verifying…' : 'Verify email'}
        </button>

        <p className="mt-4 text-center text-sm" style={{ color: 'rgba(255,255,255,.5)' }}>
          Didn't get a code?{' '}
          <button
            type="button"
            onClick={handleResend}
            disabled={resendCooldown > 0 || !email}
            style={{ color: 'white', fontWeight: 500, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
          >
            {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}
          </button>
        </p>
        <p className="mt-2 text-center text-sm" style={{ color: 'rgba(255,255,255,.5)' }}>
          <Link to="/student/login" style={{ color: 'white', fontWeight: 500 }}>
            Back to sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
