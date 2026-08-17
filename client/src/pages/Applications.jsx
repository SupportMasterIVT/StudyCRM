import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardX, ChevronLeft, ChevronRight } from 'lucide-react';
import { listApplications } from '../api/applications';
import { exportApplications } from '../api/exports';
import ApplicationStatusBadge, { APPLICATION_STATUS_LABELS } from '../components/ApplicationStatusBadge';
import ExportButton from '../components/ExportButton';
import { useAuth } from '../context/AuthContext';

const FILTERS = [{ value: '', label: 'All' }, ...Object.entries(APPLICATION_STATUS_LABELS).map(([value, label]) => ({ value, label }))];

export default function Applications() {
  const navigate = useNavigate();
  const { auth } = useAuth();
  const [applications, setApplications] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const limit = 25;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    listApplications({ page, limit, ...(status ? { status } : {}) })
      .then((data) => {
        if (cancelled) return;
        setApplications(data.applications);
        setTotal(data.total);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [page, status]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="section-card">
      <div className="section-header">
        <h3>Applications</h3>
        {auth?.user?.canSeeAll && (
          <ExportButton onExport={(format) => exportApplications({ format, ...(status ? { status } : {}) })} />
        )}
      </div>
      <div className="filter-bar">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            className={`filter-btn ${status === f.value ? 'active' : ''}`}
            onClick={() => {
              setPage(1);
              setStatus(f.value);
            }}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Lead</th>
              <th>Destination</th>
              <th>University</th>
              <th>Course</th>
              <th>Intake</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={6}><div className="empty-state"><p>Loading…</p></div></td></tr>
            )}
            {!loading && applications.length === 0 && (
              <tr><td colSpan={6}><div className="empty-state"><div className="icon"><ClipboardX size={40} /></div><h3>No applications found</h3></div></td></tr>
            )}
            {applications.map((app) => (
              <tr key={app._id} onClick={() => navigate(`/applications/${app._id}`)}>
                <td style={{ color: 'var(--primary)', fontWeight: 500 }}>{app.lead?.name || 'Unknown'}</td>
                <td>{app.destinationCountry || '—'}</td>
                <td>{app.targetUniversity || '—'}</td>
                <td>{app.targetCourse || '—'}</td>
                <td>{app.intake || '—'}</td>
                <td><ApplicationStatusBadge status={app.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="pagination">
        <span className="pagination-info">Page {page} of {totalPages} ({total} applications)</span>
        <div className="flex gap-1">
          <button type="button" className="page-btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft size={14} /></button>
          <span className="page-btn active">{page}</span>
          <button type="button" className="page-btn" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}><ChevronRight size={14} /></button>
        </div>
      </div>
    </div>
  );
}
