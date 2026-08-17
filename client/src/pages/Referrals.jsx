import { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { listReferrals, createReferral, updateReferral, getReferralKPIs } from '../api/referrals';
import { useAuth } from '../context/AuthContext';
import ReferralStatusBadge from '../components/ReferralStatusBadge';
import LeadPicker from '../components/LeadPicker';

const ASK_MOMENTS = ['Post-offer', 'Post-visa', 'Pre-departure', 'Alumni 30/90 day', 'Parent satisfaction call'];
const RECOGNITION_TYPES = ['Thank you', 'Certificate', 'Fee credit (ethical)', 'Priority counselling for sibling', 'None'];

function LogReferralModal({ onClose, onSaved }) {
  const [newLead, setNewLead] = useState(null);
  const [referrerLead, setReferrerLead] = useState(null);
  const [referrerMobile, setReferrerMobile] = useState('');
  const [askMoment, setAskMoment] = useState('');
  const [recognitionType, setRecognitionType] = useState('None');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!newLead) return setError('Choose the new (referred) lead first');
    if (!referrerLead && !referrerMobile.trim()) return setError('Choose a referrer lead, or enter their mobile number');

    setSaving(true);
    setError(null);
    try {
      await createReferral({
        newLead: newLead._id,
        referrerLead: referrerLead?._id,
        referrerMobile: referrerMobile.trim() || undefined,
        askMoment: askMoment || undefined,
        recognitionType,
        notes,
      });
      toast.success('Referral logged');
      onSaved();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ width: 560 }}>
        <div className="modal-header">
          <h2>Log Referral</h2>
          <button type="button" className="modal-close" onClick={onClose}><X size={16} /></button>
        </div>

        {error && (
          <p className="mb-3 rounded px-3 py-2 text-sm" style={{ background: 'var(--destructive-light)', color: 'var(--destructive)' }}>
            {error}
          </p>
        )}

        <form onSubmit={handleSubmit}>
          <LeadPicker label="Referred by (existing lead)" value={referrerLead} onChange={setReferrerLead} placeholder="Search leads by name, email, or phone…" />
          {!referrerLead && (
            <div className="form-group">
              <label>Or referrer's mobile number</label>
              <input className="form-input" placeholder="For a referrer with no lead record (e.g. an alumnus)" value={referrerMobile} onChange={(e) => setReferrerMobile(e.target.value)} />
            </div>
          )}

          <LeadPicker label="New lead (who was referred)" value={newLead} onChange={setNewLead} placeholder="Search leads by name, email, or phone…" />

          <div className="detail-grid">
            <div className="form-group">
              <label>Ask Moment</label>
              <select className="form-select" value={askMoment} onChange={(e) => setAskMoment(e.target.value)}>
                <option value="">—</option>
                {ASK_MOMENTS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Recognition Type</label>
              <select className="form-select" value={recognitionType} onChange={(e) => setRecognitionType(e.target.value)}>
                {RECOGNITION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>

          <div className="form-group">
            <label>Notes</label>
            <textarea className="form-input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Log Referral'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// Chunk 25 — canSeeAll sees the org-wide KPI strip + every referral; a plain counsellor
// sees only referrals touching a lead they own (backend-scoped, same as Applications).
export default function Referrals() {
  const { auth } = useAuth();
  const [referrals, setReferrals] = useState(null);
  const [kpis, setKpis] = useState(null);
  const [showModal, setShowModal] = useState(false);

  function load() {
    listReferrals().then((data) => setReferrals(data.referrals));
    if (auth?.user?.canSeeAll) getReferralKPIs().then(setKpis);
  }

  useEffect(load, [auth?.user?.canSeeAll]);

  async function handleMarkCompleted(referral) {
    await updateReferral(referral._id, { recognitionStatus: 'Completed' });
    load();
  }

  return (
    <div>
      {kpis && (
        <div className="stats-grid mb-4">
          <div className="stat-card">
            <div className="stat-label">% of Leads from Referral</div>
            <div className="stat-value">{kpis.pctFromReferral}%</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Referral Conversion Rate</div>
            <div className="stat-value">{kpis.conversionRate}%</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Total Referrals</div>
            <div className="stat-value">{kpis.totalReferrals}</div>
          </div>
        </div>
      )}

      <div className="section-card">
        <div className="section-header">
          <h3>Referrals</h3>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowModal(true)}>
            <Plus size={14} /> Log Referral
          </button>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Referrer</th>
                <th>New Lead</th>
                <th>Ask Moment</th>
                <th>Recognition</th>
                <th>Status</th>
                <th>Converted</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {referrals === null && (
                <tr><td colSpan={7}><div className="empty-state"><p>Loading…</p></div></td></tr>
              )}
              {referrals?.length === 0 && (
                <tr><td colSpan={7}><div className="empty-state"><p>No referrals logged yet.</p></div></td></tr>
              )}
              {referrals?.map((r) => (
                <tr key={r._id}>
                  <td className="text-sm">{r.referrerLead?.name || r.referrerName || r.referrerMobile || '—'}</td>
                  <td className="text-sm">{r.newLead?.name || '—'}</td>
                  <td className="text-xs text-(--fg-muted)">{r.askMoment || '—'}</td>
                  <td className="text-sm">{r.recognitionType}</td>
                  <td><ReferralStatusBadge status={r.recognitionStatus} /></td>
                  <td className="text-sm">{r.converted ? 'Yes' : 'No'}</td>
                  <td>
                    {r.recognitionStatus === 'Pending' && r.recognitionType !== 'None' && (
                      <button type="button" className="btn btn-sm btn-secondary" onClick={() => handleMarkCompleted(r)}>
                        Mark Completed
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && <LogReferralModal onClose={() => setShowModal(false)} onSaved={load} />}
    </div>
  );
}
