import { Link } from 'react-router-dom';
import { LEAD_STATUS_LABELS, LEAD_STATUS_COLORS as PIPELINE_COLORS } from './StatusBadge';

// Shared by the Admin dashboard (full, org-wide counts) and the Counsellor workspace
// (compact, personal counts) — one stacked-bar-plus-legend implementation instead of
// two copies that would otherwise drift out of sync.
export default function PipelineBar({ counts, total, compact = false }) {
  return (
    <div className={`pipeline-bar${compact ? ' compact' : ''}`}>
      <div style={{ display: 'flex', height: compact ? '22px' : '32px', borderRadius: '6px', overflow: 'hidden' }}>
        {counts &&
          Object.entries(LEAD_STATUS_LABELS).map(([status]) => {
            const count = counts[status] || 0;
            const pct = total ? (count / total) * 100 : 0;
            return (
              <Link
                key={status}
                to={`/leads?status=${status}`}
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
                  transition: 'width .3s',
                }}
              >
                {!compact && pct > 8 ? count : ''}
              </Link>
            );
          })}
      </div>
      {!compact && (
        <div className="flex flex-wrap gap-4 mt-3 text-xs">
          {counts &&
            Object.entries(LEAD_STATUS_LABELS).map(([status, label]) => (
              <Link key={status} to={`/leads?status=${status}`} className="flex items-center gap-1.5" style={{ color: 'inherit', textDecoration: 'none' }}>
                <span
                  style={{ width: 10, height: 10, borderRadius: 2, background: PIPELINE_COLORS[status], display: 'inline-block' }}
                />
                {label} ({counts[status] || 0})
              </Link>
            ))}
        </div>
      )}
    </div>
  );
}
