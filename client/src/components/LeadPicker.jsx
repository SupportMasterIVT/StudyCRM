import { useEffect, useState } from 'react';
import { listLeads } from '../api/leads';

// Small search-and-pick widget for "find an existing lead" flows that need more than a
// dropdown (too many leads to list) but don't need a full page — shared so it can't
// drift between call sites (Referrals.jsx's referrer/new-lead pickers, LeadNew.jsx's
// referrer-lead lookup).
export default function LeadPicker({ label, value, onChange, placeholder }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);

  useEffect(() => {
    if (value || !query.trim()) {
      setResults([]);
      return;
    }
    const timeout = setTimeout(() => {
      listLeads({ search: query.trim(), limit: 8 }).then((data) => setResults(data.leads));
    }, 250);
    return () => clearTimeout(timeout);
  }, [query, value]);

  return (
    <div className="form-group">
      {label && <label>{label}</label>}
      {value ? (
        <div className="flex items-center justify-between gap-2 rounded border px-3 py-2" style={{ borderColor: 'var(--border)' }}>
          <span className="text-sm"><strong>{value.name}</strong> {value.leadCode ? `· ${value.leadCode}` : ''}</span>
          <button type="button" className="text-xs text-(--fg-muted)" onClick={() => onChange(null)}>Change</button>
        </div>
      ) : (
        <>
          <input className="form-input" placeholder={placeholder} value={query} onChange={(e) => setQuery(e.target.value)} />
          {results.length > 0 && (
            <div className="mt-1 rounded border" style={{ borderColor: 'var(--border)', maxHeight: 180, overflowY: 'auto' }}>
              {results.map((l) => (
                <button
                  type="button"
                  key={l._id}
                  className="block w-full text-left px-3 py-2 text-sm"
                  onClick={() => { onChange(l); setQuery(''); setResults([]); }}
                >
                  <strong>{l.name}</strong> {l.leadCode ? `· ${l.leadCode}` : ''}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
