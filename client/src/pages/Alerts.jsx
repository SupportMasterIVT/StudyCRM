import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertTriangle, RefreshCw, CheckCircle2 } from 'lucide-react';
import { listAlerts, resolveAlert, runAlertJobs } from '../api/alerts';
import { useCounts } from '../context/CountsContext';

// Chunk 20 — severity colors match the AlertRule config's own 4-value enum, not a
// reinvented scale.
const SEVERITY_META = {
  Critical: { color: '#DC2626' },
  High: { color: '#EA580C' },
  Medium: { color: '#D97706' },
  Low: { color: '#94A3B8' },
};

function SeverityBadge({ severity }) {
  const meta = SEVERITY_META[severity] || SEVERITY_META.Low;
  return (
    <span className="badge" style={{ background: `${meta.color}22`, color: meta.color }}>
      {severity}
    </span>
  );
}

// U14 — Escalation Matrix. Satisfies its own acceptance bar ("escalation state visible
// on the alerts screen") verbatim.
const ESCALATION_ROLE_LABELS = { head_sales_center: 'Head of Sales Center', owner_board: 'Owner/Board' };

function EscalationBadge({ alert }) {
  if (!alert.escalationLevel) return null;
  return (
    <div className="text-xs" style={{ color: 'var(--destructive)', marginTop: '0.25rem' }}>
      Escalated to {ESCALATION_ROLE_LABELS[alert.escalatedTo] || alert.escalatedTo}
      {alert.escalatedAt ? ` · ${new Date(alert.escalatedAt).toLocaleString()}` : ''}
    </div>
  );
}

const STATUS_FILTERS = [
  { value: 'Open', label: 'Open' },
  { value: 'Resolved', label: 'Resolved' },
  { value: 'all', label: 'All' },
];

export default function Alerts() {
  const navigate = useNavigate();
  const { refresh: refreshCounts } = useCounts();
  const [alerts, setAlerts] = useState(null);
  const [status, setStatus] = useState('Open');
  const [sweeping, setSweeping] = useState(false);

  function load() {
    listAlerts({ status }).then((data) => setAlerts(data.alerts));
  }

  useEffect(load, [status]);

  async function handleResolve(id, e) {
    e.stopPropagation();
    await resolveAlert(id);
    load();
    refreshCounts();
  }

  async function handleRunNow() {
    setSweeping(true);
    try {
      await runAlertJobs();
      toast.success('Alert sweep complete');
      load();
      refreshCounts();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Sweep failed');
    } finally {
      setSweeping(false);
    }
  }

  return (
    <div>
      <div className="section-card">
        <div className="section-header">
          <h3>Alerts</h3>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleRunNow} disabled={sweeping}>
            <RefreshCw size={13} className={sweeping ? 'animate-spin' : ''} /> {sweeping ? 'Sweeping…' : 'Run Sweep Now'}
          </button>
        </div>
        <div className="filter-bar">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              className={`filter-btn ${status === f.value ? 'active' : ''}`}
              onClick={() => setStatus(f.value)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Severity</th>
                <th>Code</th>
                <th>Lead</th>
                <th>Message</th>
                <th>Raised</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {alerts === null && (
                <tr><td colSpan={7}><div className="empty-state"><p>Loading…</p></div></td></tr>
              )}
              {alerts?.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <div className="empty-state">
                      <div className="icon"><CheckCircle2 size={40} /></div>
                      <h3>No {status !== 'all' ? status.toLowerCase() : ''} alerts</h3>
                      <p>Nothing needs attention right now.</p>
                    </div>
                  </td>
                </tr>
              )}
              {alerts?.map((alert) => (
                <tr
                  key={alert._id}
                  onClick={alert.entity ? () => navigate(`/leads/${alert.entity._id}`) : undefined}
                  style={!alert.entity ? { cursor: 'default' } : undefined}
                >
                  <td>
                    <SeverityBadge severity={alert.severity} />
                    <EscalationBadge alert={alert} />
                  </td>
                  <td className="text-xs text-(--fg-muted)">{alert.alertCode}</td>
                  <td>
                    {alert.entity ? (
                      <>
                        <strong>{alert.entity.name}</strong>
                        <div className="text-xs text-(--fg-muted)">{alert.entity.leadCode}</div>
                      </>
                    ) : (
                      <span className="text-(--fg-muted)">—</span>
                    )}
                  </td>
                  <td style={{ fontSize: '0.8125rem' }}>{alert.message}</td>
                  <td className="text-xs text-(--fg-muted)">{new Date(alert.createdAt).toLocaleString()}</td>
                  <td>
                    {alert.status === 'Open' ? (
                      <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--destructive)' }}>
                        <AlertTriangle size={12} /> Open
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                        <CheckCircle2 size={12} /> Resolved{alert.resolvedBy ? ` by ${alert.resolvedBy.name}` : ' (auto)'}
                      </span>
                    )}
                  </td>
                  <td>
                    {alert.status === 'Open' && (
                      <button type="button" className="btn btn-sm btn-secondary" onClick={(e) => handleResolve(alert._id, e)}>
                        Resolve
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
