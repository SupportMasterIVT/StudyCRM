import { useState } from 'react';
import toast from 'react-hot-toast';
import { RefreshCw, ExternalLink } from 'lucide-react';
import { getTrackerMatches } from '../api/leads';

// Chunk 36d — on-demand only, never fetched automatically on page load: an
// unreachable/unconfigured tracker (the common case until it's actually deployed, see
// ContextForAI/21_TRACKER_INTEGRATION.md) must never slow down or break viewing a lead.
export default function TrackerMatchesSection({ lead }) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  async function handleFindMatches() {
    setLoading(true);
    setError(null);
    try {
      const data = await getTrackerMatches(lead._id);
      setResult(data);
      if (data.programmes.length === 0 && data.scholarships.length === 0) {
        toast('No matching programmes or scholarships found for this lead’s current profile.');
      }
    } catch (err) {
      const message = err.response?.data?.error || 'Could not reach the tracker service';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-3">
        <p className="text-sm text-(--fg-muted)">
          Finds matching programmes and scholarships from the Intake + Scholarship Tracker,
          using this lead's target country/degree/field/intake/budget and latest IELTS score.
        </p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={handleFindMatches} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : undefined} />
          {loading ? 'Searching…' : 'Find Matching Programmes'}
        </button>
      </div>

      {error && (
        <div className="empty-state">
          <p>{error}</p>
        </div>
      )}

      {result && !error && (
        <>
          {result.warnings?.length > 0 && (
            <div className="mb-3 rounded px-3 py-2 text-sm" style={{ background: 'var(--accent-light)', color: 'var(--accent)' }}>
              {result.warnings.map((w, i) => <div key={i}>{w}</div>)}
            </div>
          )}

          <div className="detail-section-title">Programmes ({result.programmes.length})</div>
          {result.programmes.length === 0 ? (
            <div className="empty-state"><p>No matching programmes found.</p></div>
          ) : (
            <div className="mb-4" style={{ overflowX: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>University</th><th>Country</th><th>Course</th><th>Intake</th>
                    <th>Deadline</th><th>Tuition (approx. INR)</th><th>Min IELTS</th><th></th>
                  </tr>
                </thead>
                <tbody>
                  {result.programmes.map((p) => (
                    <tr key={p.id}>
                      <td className="text-sm">{p.university}</td>
                      <td className="text-sm">{p.country}</td>
                      <td className="text-sm">{p.course_field} ({p.degree_level})</td>
                      <td className="text-sm">{p.intake_label}</td>
                      <td className="text-sm">{p.priority_deadline || '—'}</td>
                      <td className="text-sm">{p.tuition_inr_approx ? p.tuition_inr_approx.toLocaleString('en-IN') : '—'}</td>
                      <td className="text-sm">{p.min_ielts ?? '—'}</td>
                      <td>
                        {p.source_url && (
                          <a href={p.source_url} target="_blank" rel="noreferrer" className="text-(--accent)">
                            <ExternalLink size={14} />
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="detail-section-title">Scholarships ({result.scholarships.length})</div>
          {result.scholarships.length === 0 ? (
            <div className="empty-state"><p>No matching scholarships found.</p></div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr><th>Name</th><th>Country</th><th>Amount</th><th>Deadline</th><th>Confidence</th><th></th></tr>
                </thead>
                <tbody>
                  {result.scholarships.map((s) => (
                    <tr key={s.id}>
                      <td className="text-sm">{s.name}</td>
                      <td className="text-sm">{s.country}</td>
                      <td className="text-sm">{s.amount_detail || s.amount_type || '—'}</td>
                      <td className="text-sm">{s.deadline || '—'}</td>
                      <td className="text-sm">{s.confidence}</td>
                      <td>
                        <a href={s.source_url} target="_blank" rel="noreferrer" className="text-(--accent)">
                          <ExternalLink size={14} />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
