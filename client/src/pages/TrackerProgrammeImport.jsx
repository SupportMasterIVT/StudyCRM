import { useState } from 'react';
import { Download, GraduationCap } from 'lucide-react';
import { previewProgrammeImport, commitProgrammeImport, downloadProgrammeImportTemplate } from '../api/trackerAdmin';

const STATUS_STYLE = {
  new: { color: 'var(--accent)', label: 'New' },
  duplicate: { color: 'var(--fg-muted)', label: 'Duplicate' },
};

// Bulk Excel/CSV upload for adding universities/programmes to the tracker — same
// two-step preview-then-commit pattern as ImportLeadsModal.jsx, but a full page (there
// is no existing "Programmes" list page in the CRM to hang a modal off of) writing to
// the tracker's own database via the CRM's tracker-programmes proxy routes.
export default function TrackerProgrammeImport() {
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
      const data = await previewProgrammeImport(fd);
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
      const data = await commitProgrammeImport(newRows);
      setResult(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Import failed');
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    setFile(null);
    setPreview(null);
    setResult(null);
    setError(null);
  }

  return (
    <div className="section-card">
      <div className="section-header">
        <h3>Import Universities</h3>
      </div>

      <div style={{ padding: 20 }}>
      <p className="text-sm text-(--fg-secondary) mb-4">
        Upload a CSV or Excel file to bulk-add university/programme records to the tracker. You'll
        see a preview — including which rows are new vs. already exist — before anything is saved.
      </p>

      {error && (
        <p className="mb-3 rounded px-3 py-2 text-sm" style={{ background: 'var(--destructive-light)', color: 'var(--destructive)' }}>
          {error}
        </p>
      )}

      {!preview && !result && (
        <form onSubmit={handlePreview}>
          <div className="mb-3">
            <button type="button" className="btn btn-secondary btn-sm" onClick={downloadProgrammeImportTemplate}>
              <Download size={14} /> Download template
            </button>
          </div>
          <div className="form-group">
            <label>File (.csv or .xlsx)</label>
            <input type="file" className="w-full" accept=".csv,.xlsx,.xls" onChange={(e) => setFile(e.target.files[0])} />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Parsing…' : 'Preview Import'}
          </button>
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

          <div style={{ maxHeight: 360, overflowY: 'auto', overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Row</th><th>Record Code</th><th>University</th><th>Country</th>
                  <th>Degree</th><th>Course/Field</th><th>Intake</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.rowNumber} style={{ cursor: 'default' }}>
                    <td>{r.rowNumber}</td>
                    <td>{r.record_code}</td>
                    <td>{r.university}</td>
                    <td>{r.country}</td>
                    <td>{r.degree_level}</td>
                    <td>{r.course_field}</td>
                    <td>{r.intake_label}</td>
                    <td style={{ color: STATUS_STYLE[r.status].color }}>{STATUS_STYLE[r.status].label}</td>
                  </tr>
                ))}
                {preview.errors.map((e) => (
                  <tr key={`err-${e.rowNumber}`} style={{ cursor: 'default' }}>
                    <td>{e.rowNumber}</td>
                    <td colSpan={6} style={{ color: 'var(--destructive)' }}>{e.message}</td>
                    <td style={{ color: 'var(--destructive)' }}>Error</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex gap-2 mt-4">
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
          <div className="empty-state" style={{ padding: '24px 0' }}>
            <div className="icon"><GraduationCap size={40} /></div>
            <h3>{result.created} programme{result.created === 1 ? '' : 's'} created</h3>
            {result.skippedDuplicate.length > 0 && (
              <p className="text-sm text-(--fg-muted)">{result.skippedDuplicate.length} skipped (already existed).</p>
            )}
            {result.skippedInvalid.length > 0 && (
              <p className="text-sm" style={{ color: 'var(--destructive)' }}>
                {result.skippedInvalid.length} skipped (invalid data).
              </p>
            )}
            {result.failed.length > 0 && (
              <p className="text-sm" style={{ color: 'var(--destructive)' }}>
                {result.failed.length} failed — {result.failed[0].message}
                {result.failed.length > 1 ? ` (and ${result.failed.length - 1} more)` : ''}
              </p>
            )}
          </div>
          <button type="button" className="btn btn-primary" onClick={reset}>Import another file</button>
        </div>
      )}
      </div>
    </div>
  );
}
