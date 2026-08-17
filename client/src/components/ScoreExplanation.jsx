import { useState } from 'react';
import toast from 'react-hot-toast';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { updateLead } from '../api/leads';

// Chunk 24 — "the system can explain exactly why a lead received its score" (this
// chunk's own acceptance bar). Renders the lead's stored scoreBreakdown as-is — every
// factor, including zero-scored ones, exactly what server/services/scoringEngine.js
// computed, never a second copy of the scoring logic here.
const BAND_CLASS = { High: 'badge-enrolled', Medium: 'badge-contacted', Low: 'badge-lost' };

export default function ScoreExplanation({ lead, onPriorityApplied }) {
  const [applying, setApplying] = useState(false);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const breakdown = lead.scoreBreakdown || [];
  const band = lead.scoreBand || 'Low';
  const suggestionDiffers = band !== lead.priority;

  async function handleApplyPriority() {
    setApplying(true);
    try {
      await updateLead(lead._id, { priority: band });
      toast.success(`Priority set to ${band}`);
      onPriorityApplied?.();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not update priority');
    } finally {
      setApplying(false);
    }
  }

  return (
    <div>
      <div className="flex items-center gap-3 mb-3">
        <span style={{ fontSize: '1.5rem', fontWeight: 700 }}>{lead.leadScore ?? 0}</span>
        <span className="text-sm text-(--fg-muted)">/ 100</span>
        <span className={`badge ${BAND_CLASS[band] || 'badge-lost'}`}>{band}</span>
        {lead.scoreUpdatedAt && (
          <span className="text-xs text-(--fg-muted)">
            Updated {new Date(lead.scoreUpdatedAt).toLocaleString()}
          </span>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 mb-3 rounded px-3 py-2" style={{ background: 'var(--accent-light)', color: 'var(--accent)' }}>
        <span className="text-sm">
          Score suggests <strong>{band}</strong> priority · current: <strong>{lead.priority}</strong>
        </span>
        {suggestionDiffers && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleApplyPriority} disabled={applying}>
            {applying ? 'Applying…' : `Apply ${band}`}
          </button>
        )}
      </div>

      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowBreakdown((value) => !value)} aria-expanded={showBreakdown}>
        {showBreakdown ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        {showBreakdown ? 'Hide score breakdown' : 'View score breakdown'}
      </button>

      {showBreakdown && (
        <div className="mt-3" style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr><th>Factor</th><th>Condition</th><th>Points</th></tr>
            </thead>
            <tbody>
              {breakdown.length === 0 && <tr><td colSpan={3}><div className="empty-state"><p>Score not yet calculated.</p></div></td></tr>}
              {breakdown.map((f) => (
                <tr key={f.factorCode}>
                  <td className="text-sm">{f.factor}</td>
                  <td className="text-xs text-(--fg-muted)">{f.condition}</td>
                  <td className="text-sm" style={{ color: f.pointsAwarded > 0 ? 'var(--accent)' : f.pointsAwarded < 0 ? 'var(--destructive)' : undefined }}>
                    {f.pointsAwarded > 0 ? `+${f.pointsAwarded}` : f.pointsAwarded}
                    {f.maxPoints ? <span className="text-(--fg-muted)"> / {f.maxPoints}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
