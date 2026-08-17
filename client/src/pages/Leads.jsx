import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { SearchX, ChevronLeft, ChevronRight } from 'lucide-react';
import { listLeads } from '../api/leads';
import { listCounselors } from '../api/counselors';
import { useAuth } from '../context/AuthContext';
import { useCounts } from '../context/CountsContext';
import StatusBadge, { LEAD_STATUS_LABELS } from '../components/StatusBadge';
import ImportLeadsModal from '../components/ImportLeadsModal';
import ExportButton from '../components/ExportButton';
import { exportLeads } from '../api/exports';

const FILTERS = [{ value: '', label: 'All' }, ...Object.entries(LEAD_STATUS_LABELS).map(([value, label]) => ({ value, label }))];
const FOLLOWUP_FILTERS = [
  { value: '', label: 'All Follow-ups' },
  { value: 'today', label: "Due Today" },
  { value: 'pending', label: 'Pending' },
];

export default function Leads() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const search = searchParams.get('search') || '';
  const { auth } = useAuth();
  // Import CSV and the counselor-filter dropdown both depend on GET/POST
  // /api/counselors and /leads/import/*, which are canEditConfig-gated on the backend.
  const canManageCounselors = !!auth?.user?.canEditConfig;
  const isSelfScopedOnly = !auth?.user?.canOwnLeads && !auth?.user?.canSeeAll;
  const { refresh: refreshCounts } = useCounts();

  const [leads, setLeads] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  // Lazy initializers so a link like /leads?status=enrolled (e.g. from a Dashboard stat
  // card) lands pre-filtered — read once on mount, then these become normal local state
  // the filter-bar controls freely change afterward.
  const [status, setStatus] = useState(() => searchParams.get('status') || '');
  const [assignedTo, setAssignedTo] = useState(() => searchParams.get('assignedTo') || '');
  const [followUp, setFollowUp] = useState(() => searchParams.get('followUp') || '');
  const [unattendedOnly, setUnattendedOnly] = useState(() => searchParams.get('unattended') === 'true');
  const [counselors, setCounselors] = useState(null);
  const [loading, setLoading] = useState(true);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const limit = 25;

  useEffect(() => {
    if (canManageCounselors) listCounselors().then((data) => setCounselors(data.counselors));
  }, [canManageCounselors]);

  function load() {
    setLoading(true);
    listLeads({
      page,
      limit,
      ...(status ? { status } : {}),
      ...(search ? { search } : {}),
      ...(assignedTo ? { assignedTo } : {}),
      ...(followUp ? { followUp } : {}),
      ...(unattendedOnly ? { unattended: true } : {}),
    })
      .then((data) => {
        setLeads(data.leads);
        setTotal(data.total);
      })
      .finally(() => setLoading(false));
  }

  useEffect(load, [page, status, search, assignedTo, followUp, unattendedOnly]);
  useEffect(() => setPage(1), [status, search, assignedTo, followUp, unattendedOnly]);

  // Used after mutations (add/import/status changes) so the sidebar nav badges
  // (Leads/Applications count) don't go stale without a full page reload.
  function loadAndRefreshCounts() {
    load();
    refreshCounts();
  }

  const totalPages = Math.max(1, Math.ceil(total / limit));

  function openLead(leadId) {
    navigate(`/leads/${leadId}`);
  }

  return (
    <div>
      <div className="section-card">
        <div className="section-header">
          <h3>{isSelfScopedOnly ? 'My Submitted Leads' : 'All Leads'}</h3>
          <div className="flex gap-2 items-center">
            {auth?.user?.canSeeAll && (
              <ExportButton
                onExport={(format) =>
                  exportLeads({
                    format,
                    ...(status ? { status } : {}),
                    ...(assignedTo ? { assignedTo } : {}),
                    ...(followUp ? { followUp } : {}),
                    ...(unattendedOnly ? { unattended: true } : {}),
                  })
                }
              />
            )}
            {canManageCounselors && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setImportModalOpen(true)}>
                + Import CSV
              </button>
            )}
            <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/leads/new')}>
              + Add Lead
            </button>
          </div>
        </div>
        <div className="filter-bar">
          {FILTERS.map((f) => (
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
        <div className="filter-bar">
          {canManageCounselors && (
            <select className="form-select" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
              <option value="">All Counselors</option>
              <option value="unassigned">Unassigned</option>
              {counselors?.map((c) => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </select>
          )}
          {FOLLOWUP_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              className={`filter-btn ${followUp === f.value ? 'active' : ''}`}
              onClick={() => setFollowUp(f.value)}
            >
              {f.label}
            </button>
          ))}
          <button
            type="button"
            className={`filter-btn ${unattendedOnly ? 'active' : ''}`}
            onClick={() => setUnattendedOnly((v) => !v)}
            title="Leads with no follow-up logged yet"
          >
            Unattended
          </button>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Contact</th>
                <th>Source</th>
                <th>Status</th>
                <th>Counselor</th>
                <th>Next Follow-up</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-state">
                      <p>Loading…</p>
                    </div>
                  </td>
                </tr>
              )}
              {!loading && leads.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-state">
                      <div className="icon"><SearchX size={40} /></div>
                      <h3>No leads found</h3>
                      <p>Try adjusting your filters</p>
                    </div>
                  </td>
                </tr>
              )}
              {leads.map((lead) => (
                <tr key={lead._id} onClick={() => openLead(lead._id)}>
                  <td><strong>{lead.name}</strong></td>
                  <td style={{ fontSize: '0.75rem' }}>
                    {lead.phone || '—'}
                    <br />
                    <span style={{ color: 'var(--fg-muted)' }}>{lead.email}</span>
                  </td>
                  <td className="capitalize">{lead.source.replace(/_/g, ' ')}</td>
                  <td><StatusBadge status={lead.status} /></td>
                  <td>{lead.assignedTo?.name || 'Unassigned'}</td>
                  <td>{lead.nextFollowUpDate ? new Date(lead.nextFollowUpDate).toLocaleDateString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          <span className="pagination-info">
            Showing {leads.length} of {total} leads
          </span>
          <div className="flex gap-1">
            <button type="button" className="page-btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft size={14} /></button>
            <span className="page-btn active">{page}</span>
            <button type="button" className="page-btn" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}><ChevronRight size={14} /></button>
          </div>
        </div>
      </div>

      {importModalOpen && (
        <ImportLeadsModal onClose={() => setImportModalOpen(false)} onImported={loadAndRefreshCounts} />
      )}
    </div>
  );
}
