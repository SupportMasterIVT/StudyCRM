import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, FileEdit } from 'lucide-react';
import { getLead } from '../api/leads';
import { createEditRequest } from '../api/editRequests';
import StatusBadge from '../components/StatusBadge';

// Read-only detail view for Agent/Partner (addendum, 2026-07-30) — deliberately a
// separate, much smaller page rather than reworking the large counselor/admin
// LeadDetail.jsx: an Agent/Partner never owns, changes stage on, or directly edits a
// lead (15_BLUEPRINT_ALERTS_ROLES.md), so almost none of that page's surface applies.
// A correction goes through the "Request Edit" modal below instead.
const EDITABLE_FIELDS = [
  { key: 'name', label: 'Full Name' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'altPhone', label: 'Alternate Phone' },
  { key: 'altEmail', label: 'Alternate Email' },
  { key: 'city', label: 'City' },
  { key: 'areaSociety', label: 'Area / Society' },
  { key: 'state', label: 'State' },
  { key: 'targetCountry1', label: 'Target Country' },
  { key: 'targetIntake', label: 'Target Intake' },
  { key: 'targetField', label: 'Target Field' },
  { key: 'budgetRange', label: 'Budget Range' },
  { key: 'parentName', label: 'Parent Name' },
  { key: 'parentMobile', label: 'Parent Mobile' },
  { key: 'parentEmail', label: 'Parent Email' },
];

export default function AgentLeadDetail() {
  const { id } = useParams();
  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(true);
  const [requestOpen, setRequestOpen] = useState(false);
  const [field, setField] = useState(EDITABLE_FIELDS[0].key);
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function load() {
    setLoading(true);
    getLead(id)
      .then((data) => setLead(data.lead))
      .finally(() => setLoading(false));
  }

  useEffect(load, [id]);

  function openRequestModal() {
    setField(EDITABLE_FIELDS[0].key);
    setValue(lead?.[EDITABLE_FIELDS[0].key] || '');
    setReason('');
    setRequestOpen(true);
  }

  async function handleSubmitRequest(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createEditRequest(id, { requestedChanges: { [field]: value }, reason });
      toast.success('Edit request submitted for admin review');
      setRequestOpen(false);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not submit edit request');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <p className="text-sm text-(--fg-muted)">Loading…</p>;
  if (!lead) return <p className="text-sm text-(--fg-muted)">Lead not found.</p>;

  return (
    <div>
      <Link to="/leads" className="flex items-center gap-1 mb-4" style={{ fontSize: '0.8125rem' }}>
        <ArrowLeft size={14} /> Back to My Leads
      </Link>

      <div className="section-card">
        <div className="section-header">
          <div>
            <h3>{lead.name}</h3>
            <div style={{ fontSize: '0.75rem', color: 'var(--fg-muted)' }}>{lead.leadCode}</div>
          </div>
          <div className="flex items-center gap-3">
            <StatusBadge status={lead.status} />
            <button type="button" className="btn btn-primary btn-sm" onClick={openRequestModal}>
              <FileEdit size={13} /> Request Edit
            </button>
          </div>
        </div>

        <div className="detail-grid">
          <Field label="Phone" value={lead.phone} />
          <Field label="Email" value={lead.email} />
          <Field label="City" value={lead.city} />
          <Field label="Target Country" value={lead.targetCountry1} />
          <Field label="Target Intake" value={lead.targetIntake} />
          <Field label="Assigned Counselor" value={lead.assignedTo?.name || 'Unassigned yet'} />
          <Field label="Submitted On" value={new Date(lead.createdAt).toLocaleDateString()} />
        </div>

        <p className="text-sm mt-4" style={{ color: 'var(--fg-muted)' }}>
          This is a read-only view of a lead you submitted. To fix a mistake (e.g. a
          wrong phone number), use "Request Edit" — an admin reviews and applies it.
        </p>
      </div>

      {requestOpen && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setRequestOpen(false)}>
          <form className="modal" style={{ width: '90vw', maxWidth: 480 }} onSubmit={handleSubmitRequest}>
            <div className="modal-header">
              <h2>Request an Edit</h2>
            </div>
            <div className="login-field">
              <label>Field</label>
              <select
                className="form-select"
                value={field}
                onChange={(e) => {
                  setField(e.target.value);
                  setValue(lead?.[e.target.value] || '');
                }}
              >
                {EDITABLE_FIELDS.map((f) => (
                  <option key={f.key} value={f.key}>{f.label}</option>
                ))}
              </select>
            </div>
            <div className="login-field">
              <label>New Value</label>
              <input value={value} onChange={(e) => setValue(e.target.value)} required />
            </div>
            <div className="login-field">
              <label>Reason</label>
              <input value={reason} onChange={(e) => setReason(e.target.value)} required placeholder="e.g. typo in phone number" />
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setRequestOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Submitting…' : 'Submit Request'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function Field({ label, value }) {
  return (
    <div>
      <div className="text-xs" style={{ color: 'var(--fg-muted)' }}>{label}</div>
      <div className="text-sm">{value || '—'}</div>
    </div>
  );
}
