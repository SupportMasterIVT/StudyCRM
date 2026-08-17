import { useState } from 'react';
import { X } from 'lucide-react';
import { previewLeadImport, commitLeadImport } from '../api/leads';

const STATUS_STYLE = {
  new: { color: 'var(--accent)', label: 'New' },
  duplicate: { color: 'var(--fg-muted)', label: 'Duplicate' },
};

export default function ImportLeadsModal({ onClose, onImported }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  async function handlePreview(e) {
    e.preventDefault();
    if (!file) {
      setError('Choose a .csv or .xlsx file first');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const data = await previewLeadImport(fd);
      setPreview(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not parse file');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm() {
    setLoading(true);
    setError(null);
    try {
      const newRows = preview.rows.filter((r) => r.status === 'new');
      const data = await commitLeadImport(newRows);
      setResult(data);
      onImported();
    } catch (err) {
      setError(err.response?.data?.error || 'Import failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ width: 640 }}>
        <div className="modal-header">
          <h2>Import Leads</h2>
          <button type="button" className="modal-close" onClick={onClose}><X size={16} /></button>
        </div>

        {error && (
          <p className="mb-3 rounded px-3 py-2 text-sm" style={{ background: 'var(--destructive-light)', color: 'var(--destructive)' }}>
            {error}
          </p>
        )}

        {!preview && !result && (
          <form onSubmit={handlePreview}>
            <p className="text-sm text-(--fg-secondary) mb-4">
              Upload a CSV or Excel file to bulk import leads. You'll see a preview — including
              which rows are new vs. already exist — before anything is saved.
            </p>
            <div className="form-group">
              <label>File (.csv or .xlsx)</label>
              <input type="file" className="w-full" accept=".csv,.xlsx,.xls" onChange={(e) => setFile(e.target.files[0])} />
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? 'Parsing…' : 'Preview Import'}
              </button>
            </div>
          </form>
        )}

        {preview && !result && (
          <div>
            <div className="flex gap-4 mb-4 text-sm">
              <span style={{ color: 'var(--accent)' }}>{preview.summary.newCount} new</span>
              <span style={{ color: 'var(--fg-muted)' }}>{preview.summary.duplicateCount} duplicate</span>
              <span style={{ color: 'var(--destructive)' }}>{preview.summary.errorCount} errors</span>
              <span className="text-(--fg-muted)">({preview.summary.totalRows} rows total)</span>
            </div>

            <div style={{ maxHeight: 280, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
              <table className="data-table">
                <thead>
                  <tr><th>Row</th><th>Name</th><th>Email</th><th>Phone</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {preview.rows.map((r) => (
                    <tr key={r.rowNumber} style={{ cursor: 'default' }}>
                      <td>{r.rowNumber}</td>
                      <td>{r.name}</td>
                      <td>{r.email}</td>
                      <td>{r.phone || '—'}</td>
                      <td style={{ color: STATUS_STYLE[r.status].color }}>{STATUS_STYLE[r.status].label}</td>
                    </tr>
                  ))}
                  {preview.errors.map((e) => (
                    <tr key={`err-${e.rowNumber}`} style={{ cursor: 'default' }}>
                      <td>{e.rowNumber}</td>
                      <td colSpan={3} style={{ color: 'var(--destructive)' }}>{e.message}</td>
                      <td style={{ color: 'var(--destructive)' }}>Error</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setPreview(null)}>Back</button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={loading || preview.summary.newCount === 0}
                onClick={handleConfirm}
              >
                {loading ? 'Importing…' : `Confirm Import (${preview.summary.newCount})`}
              </button>
            </div>
          </div>
        )}

        {result && (
          <div>
            <p className="text-sm mb-2">
              <strong style={{ color: 'var(--accent)' }}>{result.created}</strong> leads created.
            </p>
            {result.skippedDuplicate.length > 0 && (
              <p className="text-sm text-(--fg-muted) mb-1">{result.skippedDuplicate.length} skipped (already existed).</p>
            )}
            {result.skippedInvalid.length > 0 && (
              <p className="text-sm mb-1" style={{ color: 'var(--destructive)' }}>
                {result.skippedInvalid.length} skipped (invalid data).
              </p>
            )}
            <div className="modal-footer">
              <button type="button" className="btn btn-primary" onClick={onClose}>Done</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
