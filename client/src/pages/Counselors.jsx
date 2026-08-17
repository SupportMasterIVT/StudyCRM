import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { X, UsersRound, Circle } from 'lucide-react';
import toast from 'react-hot-toast';
import { listCounselors, createCounselor, updateCounselor, reassignLeads } from '../api/counselors';
import { useCounts } from '../context/CountsContext';
import CounselorDetailPanel from '../components/CounselorDetailPanel';

// Chunk 13 — full 7-role blueprint set (matches Layout.jsx's AVATAR_COLORS/ROLE_LABELS);
// agent/partner accounts (self-service signup) also land in this same table.
const ROLE_COLORS = {
  owner_board: '#DC2626',
  head_sales_center: '#EA580C',
  counsellor: '#2563EB',
  counsellor_btl: '#0891B2',
  digital_ttl: '#059669',
  agent: '#D97706',
  partner: '#7C3AED',
};
const ROLE_LABELS = {
  owner_board: 'Owner/Board',
  head_sales_center: 'Head of Sales',
  counsellor: 'Counsellor',
  counsellor_btl: 'Counsellor (BTL)',
  digital_ttl: 'Digital/TTL',
  agent: 'Agent',
  partner: 'Partner',
};
// Staff roles an admin can assign from this screen — agent/partner stay exclusively a
// self-service-signup + PendingApprovals flow (15_BLUEPRINT_ALERTS_ROLES.md), not
// something this generic role picker also creates/edits into.
const STAFF_ROLES = ['owner_board', 'head_sales_center', 'counsellor', 'counsellor_btl', 'digital_ttl'];

// Chunk 14 — "capability summaries": mirrors server/utils/rolePermissions.js's 6 flags,
// human-readable, so an admin doesn't have to remember what a role preset actually
// grants. Live-computed from whichever role is currently selected in the form (matches
// the backend's own pre-save-hook derivation exactly, same table).
const CAPABILITY_LABELS = {
  canIntake: 'Intake',
  canOwnLeads: 'Own Leads',
  canChangeStage: 'Change Stage',
  canMerge: 'Merge',
  canSeeAll: 'See All',
  canEditConfig: 'Edit Config',
};
const ROLE_PRESETS = {
  owner_board: { canIntake: true, canOwnLeads: true, canChangeStage: true, canMerge: true, canSeeAll: true, canEditConfig: true },
  head_sales_center: { canIntake: true, canOwnLeads: true, canChangeStage: true, canMerge: true, canSeeAll: true, canEditConfig: true },
  counsellor: { canIntake: true, canOwnLeads: true, canChangeStage: true, canMerge: false, canSeeAll: false, canEditConfig: false },
  counsellor_btl: { canIntake: true, canOwnLeads: true, canChangeStage: true, canMerge: false, canSeeAll: false, canEditConfig: false },
  digital_ttl: { canIntake: true, canOwnLeads: false, canChangeStage: false, canMerge: false, canSeeAll: true, canEditConfig: false },
  agent: { canIntake: true, canOwnLeads: false, canChangeStage: false, canMerge: false, canSeeAll: false, canEditConfig: false },
  partner: { canIntake: true, canOwnLeads: false, canChangeStage: false, canMerge: false, canSeeAll: false, canEditConfig: false },
};

function capabilityLabelsForRole(role) {
  const flags = ROLE_PRESETS[role] || {};
  return Object.keys(CAPABILITY_LABELS).filter((flag) => flags[flag]).map((flag) => CAPABILITY_LABELS[flag]);
}

function CapabilityChips({ role }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {capabilityLabelsForRole(role).map((label) => (
        <span
          key={label}
          className="badge"
          style={{ background: 'var(--bg)', color: 'var(--fg-secondary)', border: '1px solid var(--border)' }}
        >
          {label}
        </span>
      ))}
    </div>
  );
}

function CounselorFormModal({ mode, initial, onClose, onSaved }) {
  const isEdit = mode === 'edit';
  const [form, setForm] = useState(
    isEdit
      ? { name: initial.name, email: initial.email, phone: initial.phone || '', role: initial.role, isTrainee: initial.isTrainee }
      : { name: '', email: '', phone: '', password: '', role: 'counsellor', isTrainee: false }
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  function update(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (isEdit) {
        await updateCounselor(initial._id, form);
      } else {
        await createCounselor(form);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || `Could not ${isEdit ? 'update' : 'create'} counselor`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <h2>{isEdit ? 'Edit Employee' : 'Add Counselor'}</h2>
          <button type="button" className="modal-close" onClick={onClose}><X size={16} /></button>
        </div>
        {error && <p className="mb-3 rounded px-3 py-2 text-sm" style={{ background: 'var(--destructive-light)', color: 'var(--destructive)' }}>{error}</p>}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Full Name</label>
            <input className="form-input" required value={form.name} onChange={update('name')} placeholder="e.g. Rohan Mehta" />
          </div>
          <div className="form-group">
            <label>Email</label>
            <input className="form-input" type="email" required value={form.email} onChange={update('email')} placeholder="rohan@studyatw.com" />
          </div>
          <div className="form-group">
            <label>Phone</label>
            <input className="form-input" value={form.phone} onChange={update('phone')} placeholder="+91 98765 00000" />
          </div>
          {!isEdit && (
            <div className="form-group">
              <label>Temporary Password</label>
              <input className="form-input" type="password" required minLength={8} value={form.password} onChange={update('password')} />
            </div>
          )}
          <div className="detail-grid">
            <div className="form-group">
              <label>Role</label>
              <select className="form-select" value={form.role} onChange={update('role')}>
                {STAFF_ROLES.map((role) => (
                  <option key={role} value={role}>{ROLE_LABELS[role]}</option>
                ))}
              </select>
            </div>
            <div className="form-group flex items-end gap-2">
              <input type="checkbox" id="trainee" checked={form.isTrainee} onChange={update('isTrainee')} />
              <label htmlFor="trainee" style={{ marginBottom: 0 }}>Trainee (access churned leads)</label>
            </div>
          </div>
          <div className="form-group">
            <label style={{ fontSize: '0.75rem', color: 'var(--fg-muted)' }}>This role grants</label>
            <CapabilityChips role={form.role} />
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Counselor'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// Chunk 14 — the workflow the Chunk 13 deactivation block always needed but never had:
// when deactivation is blocked because leads are still assigned, offer a concrete way to
// resolve it (bulk-reassign to another counsellor) instead of just showing an error and
// leaving the admin to open every lead individually.
function ReassignBeforeDeactivateModal({ counselor, candidates, onClose, onDone }) {
  const [targetId, setTargetId] = useState(candidates[0]?._id || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function handleReassignAndDeactivate() {
    setSaving(true);
    setError(null);
    try {
      const { reassignedCount } = await reassignLeads(counselor._id, targetId);
      await updateCounselor(counselor._id, { isActive: false });
      toast.success(`Reassigned ${reassignedCount} lead(s) and deactivated ${counselor.name}`);
      onDone();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not reassign and deactivate');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <h2>Reassign Before Deactivating</h2>
          <button type="button" className="modal-close" onClick={onClose}><X size={16} /></button>
        </div>
        <p className="text-sm mb-3">
          <strong>{counselor.name}</strong> still has active leads assigned. Move them to another
          counsellor to continue deactivating this account.
        </p>
        {error && <p className="mb-3 rounded px-3 py-2 text-sm" style={{ background: 'var(--destructive-light)', color: 'var(--destructive)' }}>{error}</p>}
        {candidates.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--fg-muted)' }}>
            No other active counsellor is available to reassign to.
          </p>
        ) : (
          <div className="form-group">
            <label>Reassign all active leads to</label>
            <select className="form-select" value={targetId} onChange={(e) => setTargetId(e.target.value)}>
              {candidates.map((c) => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </select>
          </div>
        )}
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving || candidates.length === 0}
            onClick={handleReassignAndDeactivate}
          >
            {saving ? 'Working…' : 'Reassign & Deactivate'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Counselors() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { refresh: refreshCounts } = useCounts();
  const [counselors, setCounselors] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [reassignTarget, setReassignTarget] = useState(null);

  function load() {
    listCounselors().then((data) => setCounselors(data.counselors));
  }

  useEffect(load, []);

  function loadAndRefreshCounts() {
    load();
    refreshCounts();
  }

  async function toggleActive(counselor) {
    if (!counselor.isActive) {
      await updateCounselor(counselor._id, { isActive: true });
      load();
      return;
    }
    try {
      await updateCounselor(counselor._id, { isActive: false });
      load();
    } catch (err) {
      if (err.response?.status === 409) {
        setReassignTarget(counselor);
      } else {
        toast.error(err.response?.data?.error || 'Could not deactivate counselor');
      }
    }
  }

  const reassignCandidates = reassignTarget
    ? (counselors || []).filter((c) => c._id !== reassignTarget._id && c.isActive && c.canOwnLeads)
    : [];

  return (
    <div>
      <div className="section-card">
        <div className="section-header">
          <h3>Counselor Management</h3>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setModalOpen(true)}>
            + Add Counselor
          </button>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Role</th>
                <th>Leads</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {counselors === null && (
                <tr><td colSpan={7}><div className="empty-state"><p>Loading…</p></div></td></tr>
              )}
              {counselors?.length === 0 && (
                <tr><td colSpan={7}><div className="empty-state"><div className="icon"><UsersRound size={40} /></div><h3>No counselors yet</h3></div></td></tr>
              )}
              {counselors?.map((c) => (
                <tr key={c._id} onClick={() => navigate(`/counselors/${c._id}`)}>
                  <td>
                    <div className="flex items-center gap-2">
                      <div
                        className="user-avatar"
                        style={{ width: 24, height: 24, fontSize: '0.625rem', background: c.isTrainee ? '#8B5CF6' : ROLE_COLORS[c.role] }}
                      >
                        {c.name[0]}
                      </div>
                      <strong>{c.name}</strong>
                    </div>
                  </td>
                  <td>{c.email}</td>
                  <td>{c.phone || '—'}</td>
                  <td>
                    <div>{c.isTrainee ? 'Trainee' : ROLE_LABELS[c.role] || c.role}</div>
                    <div style={{ fontSize: '0.6875rem', color: 'var(--fg-muted)' }}>
                      {capabilityLabelsForRole(c.role).join(' · ')}
                    </div>
                  </td>
                  <td>{c.leadCount}</td>
                  <td>
                    {c.isActive ? (
                      <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                        <Circle size={8} fill="currentColor" stroke="none" /> Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--fg-muted)' }}>
                        <Circle size={8} fill="currentColor" stroke="none" /> Inactive
                      </span>
                    )}
                  </td>
                  <td>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditing(c);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${c.isActive ? 'btn-danger' : 'btn-secondary'}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleActive(c);
                        }}
                      >
                        {c.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className={`detail-overlay ${id ? 'show' : ''}`} onClick={() => navigate('/counselors')} />
      <div className={`detail-panel ${id ? 'open' : ''}`}>
        {id && <CounselorDetailPanel counselorId={id} onClose={() => navigate('/counselors')} />}
      </div>

      {modalOpen && <CounselorFormModal mode="create" onClose={() => setModalOpen(false)} onSaved={loadAndRefreshCounts} />}
      {editing && (
        <CounselorFormModal mode="edit" initial={editing} onClose={() => setEditing(null)} onSaved={loadAndRefreshCounts} />
      )}
      {reassignTarget && (
        <ReassignBeforeDeactivateModal
          counselor={reassignTarget}
          candidates={reassignCandidates}
          onClose={() => setReassignTarget(null)}
          onDone={load}
        />
      )}
    </div>
  );
}
