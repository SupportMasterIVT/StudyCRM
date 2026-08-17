import { useEffect, useState } from 'react';
import { CheckCircle2, Percent, Users, Globe, UserCheck, CalendarPlus, Star, ClipboardList, Award } from 'lucide-react';
import { getReportsOverview } from '../api/reports';
import { exportCounselorPerformance } from '../api/exports';
import ExportButton from '../components/ExportButton';

const SOURCE_LABELS = {
  wordpress_form: 'WordPress',
  student_portal_signup: 'Student Portal',
  csv_import: 'CSV Import',
  manual: 'Manually Added',
};
const SOURCE_COLORS = {
  wordpress_form: '#3B82F6',
  student_portal_signup: '#8B5CF6',
  csv_import: '#F97316',
  manual: '#14B8A6',
};

function StatCard({ color, icon, label, value }) {
  return (
    <div className="stat-card">
      <div className="stat-header">
        <div className="stat-icon" style={{ background: `${color}22`, color }}>{icon}</div>
      </div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value ?? '…'}</div>
    </div>
  );
}

function Bar({ label, right, pct, color }) {
  return (
    <div className="mb-3">
      <div className="flex justify-between text-[0.8125rem] mb-1">
        <span>{label}</span>
        <span>{right}</span>
      </div>
      <div style={{ height: 6, background: 'var(--border)', borderRadius: 3, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 3 }} />
      </div>
    </div>
  );
}

// Chunk 28's own 4 zero-target metrics — the doc's own framing is "a scoreboard for
// whether alerts are being acted on," so 0 reads as good (green), anything else as an
// open operational gap (red), same target-vs-actual convention the blueprint itself uses.
function ZeroTargetRow({ label, value }) {
  const isGood = (value ?? 0) === 0;
  return (
    <div className="flex items-center justify-between text-sm py-2" style={{ borderBottom: '1px solid var(--border)' }}>
      <span>{label}</span>
      <span style={{ color: isGood ? 'var(--accent)' : 'var(--destructive)', fontWeight: 600 }}>
        {value ?? '…'}
      </span>
    </div>
  );
}

export default function Reports() {
  const [data, setData] = useState(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  useEffect(() => {
    getReportsOverview({ ...(from ? { from } : {}), ...(to ? { to } : {}) }).then(setData);
  }, [from, to]);

  const totalBySource = data?.bySource.reduce((sum, s) => sum + s.count, 0) || 0;
  const btlReferralPct = data?.pctBtlReferral ?? 0;

  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <label className="text-sm text-(--fg-muted)">New-leads range:</label>
        <input type="date" className="form-input" style={{ width: 'auto' }} value={from} onChange={(e) => setFrom(e.target.value)} />
        <span className="text-sm text-(--fg-muted)">to</span>
        <input type="date" className="form-input" style={{ width: 'auto' }} value={to} onChange={(e) => setTo(e.target.value)} />
        {(from || to) && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setFrom(''); setTo(''); }}>
            Clear (last 7 days)
          </button>
        )}
      </div>

      <div className="stats-grid">
        <StatCard color="#8B5CF6" icon={<CheckCircle2 size={18} />} label="Total Conversions" value={data?.enrolledCount} />
        <StatCard color="#2563EB" icon={<Percent size={18} />} label="Conversion Rate" value={data ? `${data.conversionRate}%` : null} />
        <StatCard color="#059669" icon={<Users size={18} />} label="Total Leads" value={data?.totalLeads} />
        <StatCard color="#F97316" icon={<Globe size={18} />} label="Top Destination" value={data ? (data.topCountry ? `${data.topCountry.name} (${data.topCountry.pct}%)` : '—') : null} />
      </div>

      <div className="stats-grid" style={{ marginTop: '-8px' }}>
        <StatCard color="#0891B2" icon={<UserCheck size={18} />} label="Active Leads" value={data?.activeLeads} />
        <StatCard color="#14B8A6" icon={<CalendarPlus size={18} />} label="New Leads (range)" value={data?.newLeadsThisWeek} />
        <StatCard color="#D97706" icon={<Star size={18} />} label="Avg Lead Score" value={data?.avgLeadScore} />
        <StatCard color="#7C3AED" icon={<ClipboardList size={18} />} label="Applications Submitted" value={data?.applicationsSubmitted} />
        <StatCard color="#EC4899" icon={<Award size={18} />} label="Offers in Hand" value={data?.offersInHand} />
      </div>

      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
        <div className="section-card">
          <div className="section-header">
            <h3>Conversion by Counselor</h3>
            <ExportButton onExport={(format) => exportCounselorPerformance({ format, ...(from ? { from } : {}), ...(to ? { to } : {}) })} />
          </div>
          <div style={{ padding: 16 }}>
            {data?.byCounselor.length === 0 && <p className="text-sm text-(--fg-muted)">No leads assigned yet.</p>}
            {data?.byCounselor.map((c) => (
              <Bar key={c.counselorId} label={c.name} right={`${c.rate}% (${c.enrolled}/${c.total})`} pct={c.rate} color="#2563EB" />
            ))}
            {!data && <p className="text-sm text-(--fg-muted)">Loading…</p>}
          </div>
        </div>

        <div className="section-card">
          <div className="section-header"><h3>Lead Source Breakdown</h3></div>
          <div style={{ padding: 16 }}>
            {data?.bySource.map((s) => {
              const pct = totalBySource ? Math.round((s.count / totalBySource) * 100) : 0;
              return (
                <Bar
                  key={s.source}
                  label={SOURCE_LABELS[s.source] || s.source}
                  right={`${s.count} (${pct}%)`}
                  pct={pct}
                  color={SOURCE_COLORS[s.source] || '#6B7280'}
                />
              );
            })}
            {!data && <p className="text-sm text-(--fg-muted)">Loading…</p>}
          </div>
        </div>

        <div className="section-card">
          <div className="section-header"><h3>Operational Discipline</h3></div>
          <div style={{ padding: 16 }}>
            <ZeroTargetRow label="Overdue next actions" value={data?.overdueNextActions} />
            <ZeroTargetRow label="Unassigned leads" value={data?.unassignedLeads} />
            <ZeroTargetRow label="Duplicate alerts open" value={data?.duplicateAlertsOpen} />
            <ZeroTargetRow label="HRDA pending (Visa Prep)" value={data?.hrdaPendingInVisaPrep} />
          </div>
        </div>

        <div className="section-card">
          <div className="section-header"><h3>BTL / Referral Mix</h3></div>
          <div style={{ padding: 16 }}>
            <Bar
              label="Active leads from BTL / Referral"
              right={`${btlReferralPct}% (target ≥50%)`}
              pct={btlReferralPct}
              color={btlReferralPct >= 50 ? 'var(--accent)' : 'var(--destructive)'}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
