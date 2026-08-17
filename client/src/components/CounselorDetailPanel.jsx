import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, Circle } from 'lucide-react';
import { getCounselorStats } from '../api/counselors';
import { LEAD_STATUS_LABELS, LEAD_STATUS_COLORS as PIPELINE_COLORS } from './StatusBadge';

// Chunk 13 — full 7-role blueprint set (matches Layout.jsx's AVATAR_COLORS/ROLE_LABELS).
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

// Chunk 14 — "capability summaries", read straight off the counselor's own 6 permission
// flags (already returned by GET /api/counselors/:id/stats) rather than recomputed from
// a role-preset table — this is the persisted, actual value, not a pre-save prediction.
const CAPABILITY_LABELS = {
  canIntake: 'Intake',
  canOwnLeads: 'Own Leads',
  canChangeStage: 'Change Stage',
  canMerge: 'Merge',
  canSeeAll: 'See All',
  canEditConfig: 'Edit Config',
};

function CapabilityChips({ counselor }) {
  const labels = Object.keys(CAPABILITY_LABELS).filter((flag) => counselor[flag]).map((flag) => CAPABILITY_LABELS[flag]);
  return (
    <div className="flex flex-wrap gap-1.5">
      {labels.map((label) => (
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

function MiniStat({ color, label, value, to }) {
  return (
    <Link to={to} className="stat-card" style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value ?? '…'}</div>
      <div style={{ height: 3, borderRadius: 2, background: color, marginTop: 8 }} />
    </Link>
  );
}

export default function CounselorDetailPanel({ counselorId, onClose }) {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    if (!counselorId) return;
    setStats(null);
    getCounselorStats(counselorId).then(setStats);
  }, [counselorId]);

  if (!stats) {
    return (
      <>
        <div className="detail-header">
          <h2>Counselor Detail</h2>
          <button type="button" className="detail-close" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="detail-body">
          <p className="text-sm text-(--fg-muted)">Loading…</p>
        </div>
      </>
    );
  }

  const { counselor, totalLeads, enrolledCount, conversionRate, churnedCount, byStatus, bySource } = stats;

  return (
    <>
      <div className="detail-header">
        <h2>Counselor Detail</h2>
        <button type="button" className="detail-close" onClick={onClose}><X size={16} /></button>
      </div>
      <div className="detail-body">
        <div className="flex items-center gap-3 mb-5">
          <div
            className="user-avatar"
            style={{ width: 40, height: 40, fontSize: '0.875rem', background: counselor.isTrainee ? '#8B5CF6' : ROLE_COLORS[counselor.role] }}
          >
            {counselor.name[0]}
          </div>
          <div>
            <div className="text-[1.125rem] font-semibold">{counselor.name}</div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-(--fg-secondary) capitalize">
                {counselor.isTrainee ? 'Trainee' : ROLE_LABELS[counselor.role] || counselor.role}
              </span>
              <span
                className="inline-flex items-center gap-1.5 text-xs"
                style={{ color: counselor.isActive ? 'var(--accent)' : 'var(--fg-muted)' }}
              >
                <Circle size={8} fill="currentColor" stroke="none" /> {counselor.isActive ? 'Active' : 'Inactive'}
              </span>
            </div>
          </div>
        </div>

        <div className="detail-section">
          <div className="detail-section-title">Capabilities</div>
          <CapabilityChips counselor={counselor} />
        </div>

        <div className="detail-section">
          <div className="detail-section-title">Contact Information</div>
          <div className="detail-grid">
            <div>
              <div className="detail-field-label">Email</div>
              <div className="detail-field-value">{counselor.email}</div>
            </div>
            <div>
              <div className="detail-field-label">Phone</div>
              <div className="detail-field-value">{counselor.phone || '—'}</div>
            </div>
          </div>
        </div>

        <div className="detail-section">
          <div className="detail-section-title">Overall Stats</div>
          <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
            <MiniStat color="#2563EB" label="Total Leads" value={totalLeads} to={`/leads?assignedTo=${counselor._id}`} />
            <MiniStat color="#10B981" label="Enrolled" value={enrolledCount} to={`/leads?assignedTo=${counselor._id}&status=ENROLLED`} />
            <MiniStat color="#EC4899" label="Conversion Rate" value={`${conversionRate}%`} to={`/leads?assignedTo=${counselor._id}&status=ENROLLED`} />
            <MiniStat color="#8B5CF6" label="Churned" value={churnedCount} to="/churned" />
          </div>
        </div>

        <div className="detail-section">
          <div className="detail-section-title">Pipeline Breakdown</div>
          <div style={{ display: 'flex', height: '28px', borderRadius: '6px', overflow: 'hidden' }}>
            {Object.keys(LEAD_STATUS_LABELS).map((status) => {
              const count = byStatus[status] || 0;
              const pct = totalLeads ? (count / totalLeads) * 100 : 0;
              return (
                <Link
                  key={status}
                  to={`/leads?assignedTo=${counselor._id}&status=${status}`}
                  title={LEAD_STATUS_LABELS[status]}
                  style={{
                    background: PIPELINE_COLORS[status],
                    width: `${pct}%`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.625rem',
                    color: 'white',
                    fontWeight: 600,
                  }}
                >
                  {pct > 8 ? count : ''}
                </Link>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-4 mt-3 text-xs">
            {Object.entries(LEAD_STATUS_LABELS).map(([status, label]) => (
              <Link
                key={status}
                to={`/leads?assignedTo=${counselor._id}&status=${status}`}
                className="flex items-center gap-1.5"
                style={{ color: 'inherit', textDecoration: 'none' }}
              >
                <span
                  style={{ width: 10, height: 10, borderRadius: 2, background: PIPELINE_COLORS[status], display: 'inline-block' }}
                />
                {label} ({byStatus[status] || 0})
              </Link>
            ))}
          </div>
        </div>

        {bySource.length > 0 && (
          <div className="detail-section">
            <div className="detail-section-title">Lead Source Breakdown</div>
            <div className="flex flex-col gap-2">
              {bySource.map((row) => (
                <div key={row.source} className="flex items-center justify-between text-sm">
                  <span className="capitalize">{row.source.replace(/_/g, ' ')}</span>
                  <span className="text-(--fg-muted)">{row.count}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
