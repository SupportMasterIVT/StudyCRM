import { useState } from 'react';
import { Download } from 'lucide-react';
import toast from 'react-hot-toast';

// Chunk 29 — shared CSV/Excel export trigger so the choice UI isn't duplicated across
// Leads/Reports/Applications/Finance. `onExport(format)` does the actual download call.
export default function ExportButton({ onExport, label = 'Export' }) {
  const [exporting, setExporting] = useState(null);

  async function handle(format) {
    setExporting(format);
    try {
      await onExport(format);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Export failed');
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-(--fg-muted) hidden sm:inline">{label}:</span>
      <button type="button" className="btn btn-secondary btn-sm" disabled={!!exporting} onClick={() => handle('csv')}>
        <Download size={13} /> {exporting === 'csv' ? 'Exporting…' : 'CSV'}
      </button>
      <button type="button" className="btn btn-secondary btn-sm" disabled={!!exporting} onClick={() => handle('xlsx')}>
        <Download size={13} /> {exporting === 'xlsx' ? 'Exporting…' : 'Excel'}
      </button>
    </div>
  );
}
