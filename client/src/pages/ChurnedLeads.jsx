import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PhoneMissed, ChevronLeft, ChevronRight } from 'lucide-react';
import { listChurnedLeads } from '../api/leads';
import StatusBadge from '../components/StatusBadge';

// Shared practice pool for trainee counselors (02_ARCHITECTURE.md) — leads that hit
// 10 calls with no forward pipeline progress land here instead of a counselor's
// regular queue. A trainee logging a follow-up that leads to real progress un-churns
// the lead automatically (see leadController.js updateLead).
export default function ChurnedLeads() {
  const navigate = useNavigate();

  const [leads, setLeads] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const limit = 25;

  function load() {
    setLoading(true);
    listChurnedLeads({ page, limit })
      .then((data) => {
        setLeads(data.leads);
        setTotal(data.total);
      })
      .finally(() => setLoading(false));
  }

  useEffect(load, [page]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  function openLead(leadId) {
    navigate(`/leads/${leadId}`);
  }

  return (
    <div>
      <div className="section-card">
        <div className="section-header">
          <h3>Churned Leads</h3>
        </div>
        <p className="text-sm text-(--fg-secondary)" style={{ padding: '0 20px', marginTop: 12 }}>
          Leads with 10 calls and no forward progress, recycled here for practice calls.
          Making real progress on one automatically moves it back to the main pipeline.
        </p>
        <div style={{ overflowX: 'auto', marginTop: 12 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Contact</th>
                <th>Status</th>
                <th>Originally Assigned</th>
                <th>Calls Made</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={5}>
                    <div className="empty-state">
                      <p>Loading…</p>
                    </div>
                  </td>
                </tr>
              )}
              {!loading && leads.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <div className="empty-state">
                      <div className="icon"><PhoneMissed size={40} /></div>
                      <h3>No churned leads right now</h3>
                      <p>Leads land here after 10 calls with no progress.</p>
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
                  <td><StatusBadge status={lead.status} /></td>
                  <td>{lead.assignedTo?.name || 'Unassigned'}</td>
                  <td>{lead.callCountSinceLastProgress}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          <span className="pagination-info">
            Showing {leads.length} of {total} churned leads
          </span>
          <div className="flex gap-1">
            <button type="button" className="page-btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft size={14} /></button>
            <span className="page-btn active">{page}</span>
            <button type="button" className="page-btn" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}><ChevronRight size={14} /></button>
          </div>
        </div>
      </div>
    </div>
  );
}
