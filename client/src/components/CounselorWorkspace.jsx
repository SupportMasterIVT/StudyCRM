import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { PhoneCall, Clock, AlertTriangle, UserPlus, AlertCircle, ShieldAlert, ListChecks, X, Users, Mail, CheckCircle2, Star } from 'lucide-react';
import { getWorkspace, createFollowUp, getLeadStats } from '../api/leads';
import { useCounts } from '../context/CountsContext';
import StatusBadge from './StatusBadge';
import PipelineBar from './PipelineBar';

// Chunk 19 (+ later dashboard redesign) — the counsellor's landing view (Dashboard.jsx
// renders this instead of the org-wide stat-card dashboard for any canOwnLeads-and-not-
// canSeeAll role). Due-today/overdue/unattended/priority-sorted are all just different
// sorts and filters over one GET /api/leads/workspace call; the top stat row and personal
// pipeline bar reuse GET /api/leads/stats, which is already self-scoped server-side for
// this role (scopeToRole: canOwnLeads && !canSeeAll -> assignedTo: self) — same endpoint
// the Admin dashboard uses, no new backend needed for either.

const PRIORITY_COLORS = { High: '#DC2626', Medium: '#D97706', Low: '#94A3B8' };
const PRIORITY_ORDER = { High: 0, Medium: 1, Low: 2 };

const TABS = [
  { key: 'dueToday', label: 'Due Today', icon: <Clock size={14} /> },
  { key: 'overdue', label: 'Overdue', icon: <AlertTriangle size={14} /> },
  { key: 'unattended', label: 'Unattended', icon: <ListChecks size={14} /> },
  { key: 'recentlyAssigned', label: 'Recently Assigned', icon: <UserPlus size={14} /> },
];

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function isDueToday(lead, today, tomorrow) {
  if (!lead.nextFollowUpDate) return false;
  const d = new Date(lead.nextFollowUpDate);
  return d >= today && d < tomorrow;
}

function isOverdue(lead, today) {
  return !!lead.nextFollowUpDate && new Date(lead.nextFollowUpDate) < today;
}

function daysInStage(lead) {
  if (!lead.stageEnteredAt) return null;
  return Math.floor((Date.now() - new Date(lead.stageEnteredAt).getTime()) / 86400000);
}

function PriorityDot({ priority }) {
  return (
    <span
      title={`${priority} priority`}
      style={{
        display: 'inline-block',
        width: 8,
        height: 8,
        borderRadius: '50%',
        background: PRIORITY_COLORS[priority] || PRIORITY_COLORS.Medium,
        flexShrink: 0,
      }}
    />
  );
}

// Missing-information vs. blocked-stage — the two indicators the Chunk 19 spec asks
// for, both read straight off stageGate.js's existing gateReadiness.failures (no new
// gate logic here, just two icons over an existing computation).
function GateIndicators({ gateReadiness }) {
  if (!gateReadiness || gateReadiness.ready) return null;
  const missing = gateReadiness.failures.filter((f) => f.type === 'field');
  const blocked = gateReadiness.failures.filter((f) => f.type !== 'field');
  return (
    <span className="inline-flex items-center gap-1">
      {missing.length > 0 && (
        <AlertCircle size={13} color="var(--destructive)" title={`Missing: ${missing.map((f) => f.item).join(', ')}`} />
      )}
      {blocked.length > 0 && (
        <ShieldAlert size={13} color="#D97706" title={`Blocked: ${blocked.map((f) => f.item).join(', ')}`} />
      )}
    </span>
  );
}

function LeadRow({ lead, onLog, showDaysInStage }) {
  const days = showDaysInStage ? daysInStage(lead) : null;
  return (
    <div className="flex items-center justify-between gap-3" style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
      <Link
        to={`/leads/${lead._id}`}
        className="flex items-center gap-2"
        style={{ color: 'inherit', textDecoration: 'none', minWidth: 0, flex: 1 }}
      >
        <PriorityDot priority={lead.priority} />
        <div style={{ minWidth: 0 }}>
          <div className="flex items-center gap-1.5">
            <strong style={{ fontSize: '0.8125rem' }}>{lead.name}</strong>
            <GateIndicators gateReadiness={lead.gateReadiness} />
          </div>
          <div style={{ fontSize: '0.6875rem', color: 'var(--fg-muted)' }}>
            {lead.phone || '—'} · {lead.nextAction || 'No next action set'}
            {days !== null && ` · ${days}d in stage`}
          </div>
        </div>
      </Link>
      <div className="flex items-center gap-2" style={{ flexShrink: 0 }}>
        <StatusBadge status={lead.status} />
        <button type="button" className="btn btn-sm btn-secondary" onClick={() => onLog(lead)}>
          <PhoneCall size={12} /> Log
        </button>
      </div>
    </div>
  );
}

function WorkspacePanel({ icon, title, leads, emptyText, onLog, showDaysInStage }) {
  return (
    <div className="section-card">
      <div className="section-header">
        <h3 className="flex items-center gap-2">
          {icon} {title} <span style={{ color: 'var(--fg-muted)', fontWeight: 400 }}>({leads.length})</span>
        </h3>
      </div>
      <div style={{ padding: '4px 20px' }}>
        {leads.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--fg-muted)', padding: '12px 0' }}>{emptyText}</p>
        ) : (
          leads.map((lead) => <LeadRow key={lead._id} lead={lead} onLog={onLog} showDaysInStage={showDaysInStage} />)
        )}
      </div>
    </div>
  );
}

// Quick interaction logging — same createFollowUp endpoint LeadDetail's own follow-up
// form uses, just reachable without leaving the workspace.
function QuickLogModal({ lead, onClose, onLogged }) {
  const [form, setForm] = useState({ type: 'call', notes: '', nextFollowUpDate: '' });
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await createFollowUp(lead._id, {
        type: form.type,
        notes: form.notes,
        nextFollowUpDate: form.nextFollowUpDate || null,
      });
      toast.success('Interaction logged');
      onLogged();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not log interaction');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <h2>Log Interaction — {lead.name}</h2>
          <button type="button" className="modal-close" onClick={onClose}><X size={16} /></button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="detail-grid">
            <div className="form-group">
              <label>Type</label>
              <select className="form-select" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
                <option value="call">Call</option>
                <option value="email">Email</option>
                <option value="meeting">Meeting</option>
                <option value="note">Note</option>
              </select>
            </div>
            <div className="form-group">
              <label>Next Follow-up</label>
              <input
                className="form-input"
                type="date"
                value={form.nextFollowUpDate}
                onChange={(e) => setForm((f) => ({ ...f, nextFollowUpDate: e.target.value }))}
              />
            </div>
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea
              className="form-input"
              rows={3}
              style={{ resize: 'vertical' }}
              placeholder="Add notes about this interaction..."
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function CounselorWorkspace() {
  const { refresh: refreshCounts } = useCounts();
  const [leads, setLeads] = useState(null);
  const [stats, setStats] = useState(null);
  const [logging, setLogging] = useState(null);
  const [activeTab, setActiveTab] = useState('dueToday');

  function load() {
    getWorkspace().then((d) => setLeads(d.leads));
    getLeadStats().then(setStats);
  }

  useEffect(load, []);

  function handleLogged() {
    load();
    refreshCounts();
  }

  if (leads === null) {
    return <p className="text-sm" style={{ color: 'var(--fg-muted)' }}>Loading your workspace…</p>;
  }

  const today = startOfToday();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const dueToday = leads.filter((l) => isDueToday(l, today, tomorrow));
  const overdue = leads.filter((l) => isOverdue(l, today));
  const unattended = leads.filter((l) => l.unattended);
  const recentlyAssigned = [...leads]
    .sort((a, b) => new Date(b.ownerAssignedAt || b.createdAt) - new Date(a.ownerAssignedAt || a.createdAt))
    .slice(0, 5);
  // High -> Medium -> Low, then soonest next-follow-up first within the same priority;
  // leads with no follow-up date yet sort last (nothing to act on today).
  const priorityQueue = [...leads].sort((a, b) => {
    const byPriority = (PRIORITY_ORDER[a.priority] ?? 1) - (PRIORITY_ORDER[b.priority] ?? 1);
    if (byPriority !== 0) return byPriority;
    if (!a.nextFollowUpDate) return 1;
    if (!b.nextFollowUpDate) return -1;
    return new Date(a.nextFollowUpDate) - new Date(b.nextFollowUpDate);
  });

  const tabLeads = { dueToday, overdue, unattended, recentlyAssigned };
  const tabEmptyText = {
    dueToday: 'Nothing due today.',
    overdue: 'Nothing overdue.',
    unattended: 'Everything has at least one follow-up logged.',
    recentlyAssigned: 'Nothing assigned yet.',
  };

  const total = stats?.total ?? 0;
  const counts = stats?.counts;
  const needsContact = counts ? counts.NEW + counts.CONTACTED : null;

  return (
    <div>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-header"><div className="stat-icon" style={{ background: '#2563EB22', color: '#2563EB' }}><Users size={18} /></div></div>
          <div className="stat-label">My Total Leads</div>
          <div className="stat-value">{stats ? total : '…'}</div>
        </div>
        <div className="stat-card">
          <div className="stat-header"><div className="stat-icon" style={{ background: '#D9770622', color: '#D97706' }}><Mail size={18} /></div></div>
          <div className="stat-label">Needs Contact</div>
          <div className="stat-value">{needsContact ?? '…'}</div>
        </div>
        <div className="stat-card">
          <div className="stat-header"><div className="stat-icon" style={{ background: '#05966922', color: '#059669' }}><CheckCircle2 size={18} /></div></div>
          <div className="stat-label">Enrolled</div>
          <div className="stat-value">{counts?.ENROLLED ?? '…'}</div>
        </div>
        <div className="stat-card">
          <div className="stat-header"><div className="stat-icon" style={{ background: '#DC262622', color: '#DC2626' }}><AlertTriangle size={18} /></div></div>
          <div className="stat-label">Lost</div>
          <div className="stat-value">{counts?.LOST ?? '…'}</div>
        </div>
      </div>

      <div className="section-card">
        <div className="section-header">
          <h3>My Pipeline</h3>
        </div>
        <div style={{ padding: '16px' }}>
          <PipelineBar counts={counts} total={total} compact />
        </div>
      </div>

      <div className="section-card">
        <div className="section-header">
          <h3>Today's Work</h3>
        </div>
        <div className="tab-bar">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`tab-btn ${activeTab === t.key ? 'active' : ''}`}
              onClick={() => setActiveTab(t.key)}
            >
              {t.icon} {t.label} <span style={{ color: 'var(--fg-muted)' }}>({tabLeads[t.key].length})</span>
            </button>
          ))}
        </div>
        <div style={{ padding: '4px 20px' }}>
          {tabLeads[activeTab].length === 0 ? (
            <p className="text-sm" style={{ color: 'var(--fg-muted)', padding: '12px 0' }}>{tabEmptyText[activeTab]}</p>
          ) : (
            tabLeads[activeTab].map((lead) => <LeadRow key={lead._id} lead={lead} onLog={setLogging} />)
          )}
        </div>
      </div>

      <WorkspacePanel
        icon={<Star size={16} />}
        title="Priority Queue"
        leads={priorityQueue}
        emptyText="No active leads."
        onLog={setLogging}
        showDaysInStage
      />

      {logging && <QuickLogModal lead={logging} onClose={() => setLogging(null)} onLogged={handleLogged} />}
    </div>
  );
}
