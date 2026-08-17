import { useEffect, useState } from 'react';
import { Users, ClipboardList, Award, AlertTriangle, TrendingUp } from 'lucide-react';
import { getReportsOverview, getAdminDashboard } from '../api/reports';
import { getRevenueBySource, getPayoutSummary } from '../api/transactions';

function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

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

function PayoutTable({ title, rows, note }) {
  return (
    <div className="section-card">
      <div className="section-header"><h3>{title}</h3></div>
      <div style={{ padding: 16 }}>
        {note && <p className="text-xs text-(--fg-muted) mb-3">{note}</p>}
        {rows.length === 0 ? (
          <p className="text-sm text-(--fg-muted)">No payees yet.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead><tr><th>Payee</th><th>Payable</th><th>Approved</th><th>Paid</th></tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.payee._id}>
                    <td><strong>{row.payee.name}</strong>{row.payee.orgName && <div className="text-xs text-(--fg-muted)">{row.payee.orgName}</div>}</td>
                    <td>{formatINR(row.payable)}</td>
                    <td>{formatINR(row.approved)}</td>
                    <td>{formatINR(row.paid)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// Chunk 28a — canSeeAll-gated admin business-analysis dashboard
// (20_BLUEPRINT_ADMIN_DASHBOARD.md). Built against real data throughout — panels tied
// to unresolved business decisions ([TBD] commission rates, no defined incentive
// target) show that honestly rather than fabricating numbers.
export default function AdminBADashboard() {
  const [overview, setOverview] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [revenue, setRevenue] = useState(null);
  const [payouts, setPayouts] = useState(null);

  useEffect(() => {
    getReportsOverview().then(setOverview);
    getAdminDashboard().then(setDashboard);
    getRevenueBySource().then(setRevenue);
    getPayoutSummary().then((data) => setPayouts(data.payees));
  }, []);

  const funnel = dashboard?.admissionFunnel;
  const funnelSteps = funnel
    ? [
        { label: 'Leads', value: funnel.leads },
        { label: 'Qualified', value: funnel.qualified },
        { label: 'Applications', value: funnel.applications },
        { label: 'Admissions/Offers', value: funnel.admissions },
        { label: 'Enrolments', value: funnel.enrolments },
      ]
    : [];

  const maxTrend = Math.max(1, ...(dashboard?.leadTrend || []).map((d) => d.count));
  const maxRevenue = Math.max(1, ...(revenue?.bySource || []).map((r) => r.amount));
  const agentPartnerRows = (payouts || []).filter((r) => r.payeeType === 'Agent' || r.payeeType === 'Partner');
  const counsellorRows = (payouts || []).filter((r) => r.payeeType === 'Counsellor');

  return (
    <div>
      <div className="stats-grid">
        <StatCard color="#059669" icon={<Users size={18} />} label="Active Leads" value={overview?.activeLeads} />
        <StatCard color="#2563EB" icon={<TrendingUp size={18} />} label="Conversion Rate" value={overview ? `${overview.conversionRate}%` : null} />
        <StatCard color="#7C3AED" icon={<ClipboardList size={18} />} label="Applications Submitted" value={overview?.applicationsSubmitted} />
        <StatCard color="#EC4899" icon={<Award size={18} />} label="Offers in Hand" value={overview?.offersInHand} />
        <StatCard color="#DC2626" icon={<AlertTriangle size={18} />} label="On-Hand Cases (blocked)" value={dashboard?.onHandCases} />
      </div>

      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
        <div className="section-card">
          <div className="section-header"><h3>Lead Trend (last 30 days)</h3></div>
          <div style={{ padding: 16 }}>
            {!dashboard && <p className="text-sm text-(--fg-muted)">Loading…</p>}
            {dashboard?.leadTrend.length === 0 && <p className="text-sm text-(--fg-muted)">No leads in this window.</p>}
            {dashboard?.leadTrend.map((d) => (
              <Bar key={d.date} label={d.date} right={String(d.count)} pct={(d.count / maxTrend) * 100} color="#2563EB" />
            ))}
          </div>
        </div>

        <div className="section-card">
          <div className="section-header"><h3>Admission Funnel</h3></div>
          <div style={{ padding: 16 }}>
            {!dashboard && <p className="text-sm text-(--fg-muted)">Loading…</p>}
            {funnelSteps.map((step) => (
              <Bar
                key={step.label}
                label={step.label}
                right={`${step.value} (${funnel.leads ? Math.round((step.value / funnel.leads) * 100) : 0}%)`}
                pct={funnel.leads ? (step.value / funnel.leads) * 100 : 0}
                color="#059669"
              />
            ))}
          </div>
        </div>

        <div className="section-card">
          <div className="section-header"><h3>Applications by Country</h3></div>
          <div style={{ padding: 16 }}>
            {!dashboard && <p className="text-sm text-(--fg-muted)">Loading…</p>}
            {dashboard?.applicationsByCountry.length === 0 && <p className="text-sm text-(--fg-muted)">No applications yet.</p>}
            {dashboard?.applicationsByCountry.map((row) => {
              const total = dashboard.applicationsByCountry.reduce((sum, r) => sum + r.count, 0);
              const pct = total ? Math.round((row.count / total) * 100) : 0;
              return <Bar key={row.country} label={row.country} right={`${row.count} (${pct}%)`} pct={pct} color="#F97316" />;
            })}
          </div>
        </div>

        <div className="section-card">
          <div className="section-header"><h3>Revenue by Source</h3></div>
          <div style={{ padding: 16 }}>
            <p className="text-xs text-(--fg-muted) mb-3">Realized revenue only (Paid/Received) — admin-only visibility.</p>
            {!revenue && <p className="text-sm text-(--fg-muted)">Loading…</p>}
            {revenue?.bySource.length === 0 && <p className="text-sm text-(--fg-muted)">No realized revenue yet.</p>}
            {revenue?.bySource.map((row) => (
              <Bar key={row.source} label={row.source} right={formatINR(row.amount)} pct={(row.amount / maxRevenue) * 100} color="#14B8A6" />
            ))}
          </div>
        </div>

        <div className="section-card">
          <div className="section-header"><h3>Recent Admissions</h3></div>
          <div style={{ padding: 16 }}>
            {!dashboard && <p className="text-sm text-(--fg-muted)">Loading…</p>}
            {dashboard?.recentAdmissions.length === 0 && <p className="text-sm text-(--fg-muted)">No admissions yet.</p>}
            <div className="flex flex-col gap-2">
              {dashboard?.recentAdmissions.map((a) => (
                <div key={a._id} className="flex items-center justify-between text-sm">
                  <span>{a.leadName} — {a.targetUniversity || a.destinationCountry || 'Untitled'}</span>
                  <span className="text-xs text-(--fg-muted)">{new Date(a.updatedAt).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <PayoutTable title="Agent / Partner Commission" rows={agentPartnerRows} />
      <PayoutTable
        title="Counsellor Incentive"
        rows={counsellorRows}
        note="Total points/payable/approved/paid only. Target metric and eligibility threshold are not yet defined by the business — no progress bar or eligibility flag is shown until a real target exists."
      />
    </div>
  );
}
