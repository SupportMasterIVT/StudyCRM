import { createPortal } from 'react-dom';
import { X, Download, ExternalLink } from 'lucide-react';

const IMAGE_FORMATS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp'];

// Shared by the Document library and per-lead Attachments — an in-page preview instead
// of a new tab. Images render directly; PDFs render in an iframe (Cloudinary serves
// both with an inline Content-Disposition, same URL a new-tab preview would use, so
// this is just that same content shown without leaving the page). Anything else
// (docx/xlsx/pptx/etc.) can't be rendered inline by a browser at all, so it gets an
// honest fallback instead of a blank iframe.
//
// Rendered via a portal to document.body rather than in place — callers open this from
// deep inside a table row/card, and a `position: fixed` overlay nested under an
// ancestor with any filter/backdrop-filter/transform (e.g. the student portal's glass
// .section-card) gets confined to that ancestor's box instead of the viewport. The
// portal makes the modal structurally independent of wherever it's triggered from.
// `themed` opts into the student portal's glass/indigo look (.sp-theme) — the portal
// lands outside the .sp-shell subtree, so that has to be requested explicitly rather
// than inherited; pass it from any student-side caller.
export default function DocumentPreviewModal({ title, fileUrl, fileFormat, downloadHref, onClose, themed = false }) {
  const format = (fileFormat || '').toLowerCase();
  const isImage = IMAGE_FORMATS.includes(format);
  const isPdf = format === 'pdf';

  return createPortal(
    <div className={`modal-overlay ${themed ? 'sp-theme' : ''}`} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ width: '90vw', maxWidth: 1000, height: '85vh', display: 'flex', flexDirection: 'column' }}>
        <div className="modal-header" style={{ marginBottom: 12 }}>
          <h2 style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</h2>
          <div className="flex items-center gap-2">
            <a href={fileUrl} target="_blank" rel="noreferrer" className="modal-close" title="Open in new tab">
              <ExternalLink size={14} />
            </a>
            <a href={downloadHref} target="_blank" rel="noreferrer" className="modal-close" title="Download">
              <Download size={14} />
            </a>
            <button type="button" className="modal-close" onClick={onClose} title="Close">
              <X size={16} />
            </button>
          </div>
        </div>
        <div style={{ flex: 1, minHeight: 0, overflow: 'auto', background: 'var(--bg)', borderRadius: 8 }}>
          {isImage && (
            <img src={fileUrl} alt={title} style={{ maxWidth: '100%', display: 'block', margin: '0 auto' }} />
          )}
          {isPdf && (
            <iframe src={fileUrl} title={title} style={{ width: '100%', height: '100%', border: 'none' }} />
          )}
          {!isImage && !isPdf && (
            <div className="flex flex-col items-center justify-center gap-3" style={{ height: '100%' }}>
              <p className="text-sm text-(--fg-muted)">Preview isn't available for this file type.</p>
              <a href={downloadHref} target="_blank" rel="noreferrer" className="btn btn-primary btn-sm">
                Download instead
              </a>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
