import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, Mail, CheckCircle2, AlertTriangle, UserCog, Percent, ClipboardList, FolderOpen, PieChart, Trophy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getLeadStats } from '../api/leads';
import { listApplications } from '../api/applications';
import { listDocuments } from '../api/documents';
import { listCounselors } from '../api/counselors';
import { listActivity } from '../api/activity';
import { getReportsOverview } from '../api/reports';
import { formatActivityMeta } from '../utils/formatActivityMeta';
import PipelineBar from '../components/PipelineBar';
import DonutChart from '../components/DonutChart';
import { ACQUISITION_SOURCE_LABELS, ACQUISITION_SOURCE_COLORS } from '../constants/acquisitionSources';
import CounselorWorkspace from '../components/CounselorWorkspace';
import AdminBADashboard from './AdminBADashboard';

function StatCard({ color, icon, label, value, to }) {
  return (
    <Link to={to} className="stat-card" style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
      <div className="stat-header">
        <div className="stat-icon" style={{ background: `${color}22`, color }}>
          {icon}
        </div>
      </div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value ?? '…'}</div>
    </Link>
  );
}

export default function Dashboard() {
  const { auth } = useAuth();
  const canSeeAll = !!auth?.user?.canSeeAll;
  const canEditConfig = !!auth?.user?.canEditConfig;
  // Chunk 19 — a role that owns leads but doesn't see everyone else's (Counsellor,
  // Counsellor BTL) lands on the daily-work workspace here instead of the org-wide
  // stat-card dashboard below. Owner/Board, Head of Sales, and Digital/TTL are
  // unaffected (canSeeAll is true for all three).
  const isWorkspaceView = !!auth?.user?.canOwnLeads && !canSeeAll;

  const [leadStats, setLeadStats] = useState(null);
  const [appTotal, setAppTotal] = useState(null);
  const [docTotal, setDocTotal] = useState(null);
  const [counselorTotal, setCounselorTotal] = useState(null);
  const [activity, setActivity] = useState(null);
  const [overview, setOverview] = useState(null);

  useEffect(() => {
    // CounselorWorkspace fetches its own data below — skip the org-wide dashboard's
    // fetches entirely rather than wasting four network calls that render nothing.
    if (isWorkspaceView) return;
    getLeadStats().then(setLeadStats);
    listApplications({ limit: 1 }).then((d) => setAppTotal(d.total));
    listDocuments().then((d) => setDocTotal(d.documents.length));
    listActivity({ limit: 6 }).then((d) => setActivity(d.activity));
    // listCounselors is canEditConfig-gated on the backend — a canSeeAll role without
    // it (Digital_TTL) would 403, so this fetch is independently gated from the row below.
    if (canEditConfig) {
      listCounselors().then((d) =>
        setCounselorTotal(d.counselors.filter((c) => c.active !== false && !c.isTrainee).length)
      );
    }
    // /reports/overview is canSeeAll-gated on the backend, same as this whole branch.
    if (canSeeAll) {
      getReportsOverview().then(setOverview);
    }
  }, [canEditConfig, canSeeAll, isWorkspaceView]);

  if (isWorkspaceView) {
    return <CounselorWorkspace />;
  }

  const total = leadStats?.total ?? 0;
  const counts = leadStats?.counts;
  const needsContact = counts ? counts.NEW + counts.CONTACTED : null;
  const conversionRate = counts && total ? Math.round((counts.ENROLLED / total) * 100) : null;

  return (
    <div>
      <div className="stats-grid">
        <StatCard color="#2563EB" icon={<Users size={18} />} label="Total Leads" value={total || (leadStats ? 0 : null)} to="/leads" />
        <StatCard color="#D97706" icon={<Mail size={18} />} label="Needs Contact" value={needsContact} to="/leads?status=NEW" />
        <StatCard color="#059669" icon={<CheckCircle2 size={18} />} label="Enrolled" value={counts?.ENROLLED} to="/leads?status=ENROLLED" />
        <StatCard color="#DC2626" icon={<AlertTriangle size={18} />} label="Lost" value={counts?.LOST} to="/leads?status=LOST" />
      </div>

      {canSeeAll && (
        <div className="stats-grid" style={{ marginTop: '-8px' }}>
          {canEditConfig && (
            <StatCard color="#7C3AED" icon={<UserCog size={18} />} label="Active Counselors" value={counselorTotal} to="/counselors" />
          )}
          <StatCard color="#EC4899" icon={<Percent size={18} />} label="Conversion Rate" value={conversionRate != null ? `${conversionRate}%` : null} to="/reports" />
          <StatCard color="#14B8A6" icon={<ClipboardList size={18} />} label="Applications" value={appTotal} to="/applications" />
          <StatCard color="#F97316" icon={<FolderOpen size={18} />} label="Documents" value={docTotal} to="/documents" />
        </div>
      )}

      <div className="section-card">
        <div className="section-header">
          <h3>Pipeline Overview — All 16 Stages</h3>
        </div>
        <div style={{ padding: '16px' }}>
          <PipelineBar counts={counts} total={total} />
        </div>
      </div>

      <div className="dashboard-row-3">
        <div className="section-card">
          <div className="section-header">
            <h3>Recent Activity</h3>
          </div>
          <div style={{ padding: '16px' }}>
            {activity === null && <p className="text-sm text-(--fg-muted)">Loading…</p>}
            {activity?.length === 0 && <p className="text-sm text-(--fg-muted)">No activity yet.</p>}
            {activity?.length > 0 && (
              <div className="timeline">
                {activity.map((a) => (
                  <div key={a._id} className="timeline-item">
                    <div className="timeline-dot" />
                    <div className="timeline-time">
                      {new Date(a.createdAt).toLocaleString()} {a.performedBy?.name ? `by ${a.performedBy.name}` : ''}
                    </div>
                    <div className="timeline-title">
                      {a.entityType} {a.action.replace('_', ' ')}
                    </div>
                    {a.meta && Object.keys(a.meta).length > 0 && (
                      <div className="timeline-desc">{formatActivityMeta(a.meta)}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {canSeeAll && (
          <div className="section-card">
            <div className="section-header">
              <h3 className="flex items-center gap-2"><PieChart size={16} /> Lead Source Breakdown</h3>
            </div>
            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              {overview === null && <p className="text-sm text-(--fg-muted)">Loading…</p>}
              {overview?.byAcquisitionSource?.length === 0 && (
                <p className="text-sm text-(--fg-muted)">No source data yet.</p>
              )}
              {overview?.byAcquisitionSource?.length > 0 && (
                <>
                  <DonutChart
                    segments={overview.byAcquisitionSource.map((row) => ({
                      value: row.count,
                      color: ACQUISITION_SOURCE_COLORS[row.source] || 'var(--primary)',
                    }))}
                  />
                  <div className="donut-legend">
                    {overview.byAcquisitionSource.map((row) => (
                      <div key={row.source} className="donut-legend-row">
                        <span
                          style={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, background: ACQUISITION_SOURCE_COLORS[row.source] || 'var(--primary)' }}
                        />
                        {ACQUISITION_SOURCE_LABELS[row.source] || row.source}
                        <span className="donut-legend-count">{row.count}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {canSeeAll && (
          <div className="section-card">
            <div className="section-header">
              <h3 className="flex items-center gap-2"><Trophy size={16} /> Counsellor Performance</h3>
            </div>
            <div style={{ padding: '4px 20px' }}>
              {overview === null && <p className="text-sm text-(--fg-muted)" style={{ padding: '16px 0' }}>Loading…</p>}
              {overview?.byCounselor?.length === 0 && (
                <p className="text-sm text-(--fg-muted)" style={{ padding: '16px 0' }}>No counsellor data yet.</p>
              )}
              {[...(overview?.byCounselor || [])]
                .sort((a, b) => b.rate - a.rate)
                .map((row) => (
                  <div key={row.counselorId} style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                    <div className="flex items-center justify-between" style={{ fontSize: '0.8125rem', marginBottom: '6px' }}>
                      <span>
                        <strong>{row.name}</strong>{' '}
                        <span style={{ color: 'var(--fg-muted)' }}>
                          · {row.total} leads · {row.enrolled} enrolled
                        </span>
                      </span>
                      <strong>{row.rate}%</strong>
                    </div>
                    <div className="mini-bar">
                      <div className="mini-bar-fill" style={{ width: `${row.rate}%` }} />
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>

      {/* canSeeAll roles land here directly rather than needing a separate nav click —
          same landing-page branch as CounselorWorkspace above, just for the other
          side of the canSeeAll split. Some stat overlap with the cards above (e.g.
          Conversion Rate, Applications) is a known, accepted minor redundancy rather
          than a deeper dedup refactor. */}
      {canSeeAll && (
        <div className="section-card">
          <div className="section-header">
            <h3>Business Analysis</h3>
          </div>
          <div style={{ padding: '16px' }}>
            <AdminBADashboard />
          </div>
        </div>
      )}
    </div>
  );
}
