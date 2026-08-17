import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FolderOpen, BookOpen, FileX, Eye, Upload, RefreshCw, Search } from 'lucide-react';
import { listDocuments, bulkDownloadDocuments } from '../api/documents';
import { getMyDashboard, getMyDocuments, uploadMyDocument } from '../api/students';
import ViewToggle from '../components/ViewToggle';
import DocumentPreviewModal from '../components/DocumentPreviewModal';
import { DOCUMENT_CATEGORY_LABELS, DOCUMENT_CATEGORY_FILTERS, DOCUMENT_CATEGORY_COLORS } from '../constants/documentCategories';
import { downloadUrl, printDocument } from '../utils/documentActions';

// Chunk 33 — same status set/colors as LeadDetail.jsx's DocStatusBadge (a small local
// copy rather than importing from that large, unrelated employee-side page).
const MY_DOC_STATUS_META = {
  Pending: { label: 'Pending', color: '#94A3B8' },
  Received: { label: 'Received', color: '#2563EB' },
  Verified: { label: 'Verified', color: '#059669' },
  Rejected: { label: 'Rejected', color: '#DC2626' },
  Waived: { label: 'Waived', color: '#7C3AED' },
  NotRequired: { label: 'Not Required', color: '#94A3B8' },
};

function MyDocStatusBadge({ status }) {
  const meta = MY_DOC_STATUS_META[status] || MY_DOC_STATUS_META.Pending;
  return (
    <span className="badge" style={{ background: `${meta.color}22`, color: meta.color }}>
      {meta.label}
    </span>
  );
}

function DocActions({ doc, justify = 'center', onPreview }) {
  return (
    <div className={`flex items-center gap-3 text-xs ${justify === 'center' ? 'justify-center' : ''}`}>
      <button type="button" className="link-btn" onClick={() => onPreview(doc)}>Preview</button>
      <a href={downloadUrl(doc)} target="_blank" rel="noreferrer" className="link-btn">Download</a>
      <button type="button" className="link-btn" onClick={() => printDocument(doc)}>Print</button>
    </div>
  );
}

// The Documents tab: the student's own application documents (required checklist, if
// they have an assigned lead) plus the full shared resource/brochure library — the two
// halves of what used to live together on the old StudentHome dashboard.
export default function StudentDocuments() {
  const [hasLead, setHasLead] = useState(null);
  const [myDocuments, setMyDocuments] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [uploadingKey, setUploadingKey] = useState(null);
  const [adHocName, setAdHocName] = useState('');

  const [documents, setDocuments] = useState(null);
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('grid');
  const [downloading, setDownloading] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());

  const query = search.trim().toLowerCase();
  const filteredDocuments = documents?.filter((doc) => !query || doc.title.toLowerCase().includes(query));

  useEffect(() => {
    getMyDashboard().then((data) => setHasLead(data.hasLead));
  }, []);

  function refreshMyDocuments() {
    getMyDocuments().then((data) => setMyDocuments(data.documents));
  }

  useEffect(() => {
    if (hasLead) refreshMyDocuments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasLead]);

  useEffect(() => {
    listDocuments(category).then((data) => setDocuments(data.documents));
  }, [category]);

  useEffect(() => setSelectedIds(new Set()), [category]);

  async function handleUploadMyDocument(file, { leadDocumentId, name } = {}) {
    const key = leadDocumentId || 'adhoc';
    setUploadingKey(key);
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (leadDocumentId) formData.append('leadDocumentId', leadDocumentId);
      if (name) formData.append('name', name);
      await uploadMyDocument(formData);
      refreshMyDocuments();
      if (!leadDocumentId) setAdHocName('');
      toast.success('Document uploaded');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Upload failed');
    } finally {
      setUploadingKey(null);
    }
  }

  function toggleSelect(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleDownloadAll() {
    setDownloading(true);
    try {
      await bulkDownloadDocuments({ category });
    } catch (err) {
      toast.error(err.message || 'Download failed');
    } finally {
      setDownloading(false);
    }
  }

  async function handleDownloadSelected() {
    setDownloading(true);
    try {
      await bulkDownloadDocuments({ ids: Array.from(selectedIds) });
      setSelectedIds(new Set());
    } catch (err) {
      toast.error(err.message || 'Download failed');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <>
      <h1 className="sp-page-title"><FolderOpen size={20} color="var(--sp-primary)" /> Documents</h1>

      {hasLead && myDocuments !== null && (
        <div className="section-card">
          <div className="section-header">
            <h3 className="flex items-center gap-2"><FolderOpen size={16} /> My Application Documents</h3>
          </div>
          {myDocuments.length === 0 && (
            <p className="text-sm" style={{ color: 'var(--sp-fg-muted)', padding: '0 20px 16px' }}>
              No documents yet — use the form below to submit one.
            </p>
          )}
          <div style={{ padding: myDocuments.length ? '4px 20px 16px' : '0' }} className="flex flex-col gap-3">
            {myDocuments.map((doc) => (
              <div key={doc._id} className="pending-item" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="pending-item-label" style={{ fontWeight: 500 }}>{doc.name}</span>
                    <MyDocStatusBadge status={doc.status} />
                  </div>
                  {doc.status === 'Rejected' && doc.rejectionReason && (
                    <p className="text-xs mt-1" style={{ color: 'var(--sp-error)' }}>
                      Reason: {doc.rejectionReason}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 ml-auto">
                  {doc.fileUrl && (
                    <>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPreviewDoc(doc)}>
                        <Eye size={13} />
                      </button>
                      <a href={downloadUrl(doc)} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                        Download
                      </a>
                    </>
                  )}
                  {doc.status !== 'Verified' && doc.status !== 'Waived' && doc.status !== 'NotRequired' && (
                    <label className="btn btn-primary btn-sm" style={{ cursor: 'pointer' }}>
                      {uploadingKey === doc._id ? (
                        'Uploading…'
                      ) : (
                        <span className="flex items-center gap-1.5">
                          {doc.fileUrl ? <RefreshCw size={13} /> : <Upload size={13} />}
                          {doc.fileUrl ? 'Replace' : 'Upload'}
                        </span>
                      )}
                      <input
                        type="file"
                        style={{ display: 'none' }}
                        disabled={uploadingKey === doc._id}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) handleUploadMyDocument(file, { leadDocumentId: doc._id });
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div style={{ padding: '4px 20px 20px', borderTop: '1px solid var(--sp-border)' }} className="flex items-center gap-2 flex-wrap mt-2 pt-3">
            <input
              className="form-input"
              style={{ flex: 1, minWidth: 160 }}
              placeholder="Document name (e.g. Bank statement)"
              value={adHocName}
              onChange={(e) => setAdHocName(e.target.value)}
            />
            <label className="btn btn-secondary btn-sm" style={{ cursor: adHocName.trim() ? 'pointer' : 'not-allowed', opacity: adHocName.trim() ? 1 : 0.5 }}>
              {uploadingKey === 'adhoc' ? 'Uploading…' : (
                <span className="flex items-center gap-1.5"><Upload size={13} /> Upload New Document</span>
              )}
              <input
                type="file"
                style={{ display: 'none' }}
                disabled={!adHocName.trim() || uploadingKey === 'adhoc'}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file && adHocName.trim()) handleUploadMyDocument(file, { name: adHocName.trim() });
                }}
              />
            </label>
          </div>
        </div>
      )}

      <div className="section-card">
        <div className="section-header">
          <h3 className="flex items-center gap-2"><BookOpen size={16} /> Resource Library</h3>
        </div>

        <div className="filter-bar">
          <div className="topbar-search">
            <span className="icon"><Search size={14} /></span>
            <input
              type="text"
              placeholder="Search documents..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {DOCUMENT_CATEGORY_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              className={`filter-btn ${category === f.value ? 'active' : ''}`}
              onClick={() => setCategory(f.value)}
            >
              {f.label}
            </button>
          ))}
          {selectedIds.size > 0 ? (
            <button type="button" className="btn btn-primary btn-sm ml-auto" disabled={downloading} onClick={handleDownloadSelected}>
              {downloading ? 'Zipping…' : `Download Selected (${selectedIds.size})`}
            </button>
          ) : (
            category && (
              <button type="button" className="btn btn-secondary btn-sm ml-auto" disabled={downloading} onClick={handleDownloadAll}>
                {downloading ? 'Zipping…' : 'Download All'}
              </button>
            )
          )}
          <ViewToggle value={viewMode} onChange={setViewMode} className={selectedIds.size > 0 || category ? '' : 'ml-auto'} />
        </div>

        {documents === null && <div className="empty-state"><p className="text-sm text-(--fg-muted)">Loading…</p></div>}
        {documents && filteredDocuments.length === 0 && (
          <div className="empty-state">
            <div className="icon"><FileX size={40} /></div>
            <h3>
              {query
                ? `No documents matching "${search.trim()}"`
                : `No documents ${category ? `in ${DOCUMENT_CATEGORY_LABELS[category]}` : 'available yet'}`}
            </h3>
          </div>
        )}

        {viewMode === 'grid' && (
          <div className="doc-grid">
            {filteredDocuments?.map((doc) => {
              const color = DOCUMENT_CATEGORY_COLORS[doc.category] || '#667eea';
              return (
                <div key={doc._id} className="doc-card">
                  <input
                    type="checkbox"
                    className="doc-select"
                    checked={selectedIds.has(doc._id)}
                    onChange={() => toggleSelect(doc._id)}
                    title="Select for bulk download"
                  />
                  <div className="doc-icon" style={{ background: `${color}22`, color }}><BookOpen size={20} /></div>
                  <div className="doc-name">{doc.title}</div>
                  {doc.description && <div className="doc-meta">{doc.description}</div>}
                  {doc.category && (
                    <div className="mt-1">
                      <span className="badge" style={{ background: `${color}22`, color }}>{DOCUMENT_CATEGORY_LABELS[doc.category]}</span>
                    </div>
                  )}
                  {doc.categories.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-1 mt-2">
                      {doc.categories.map((c) => (
                        <span key={c} className="badge badge-contacted">{c}</span>
                      ))}
                    </div>
                  )}
                  <div className="mt-2.5">
                    <DocActions doc={doc} justify="center" onPreview={setPreviewDoc} />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {viewMode === 'list' && filteredDocuments?.length > 0 && (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      checked={filteredDocuments.every((d) => selectedIds.has(d._id))}
                      onChange={() =>
                        setSelectedIds((prev) => {
                          const allSelected = filteredDocuments.every((d) => prev.has(d._id));
                          const next = new Set(prev);
                          filteredDocuments.forEach((d) => (allSelected ? next.delete(d._id) : next.add(d._id)));
                          return next;
                        })
                      }
                      title="Select all"
                    />
                  </th>
                  <th>Name</th>
                  <th>Category</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filteredDocuments.map((doc) => {
                  const color = DOCUMENT_CATEGORY_COLORS[doc.category] || '#667eea';
                  return (
                    <tr key={doc._id} className="doc-list-row" style={{ cursor: 'default' }}>
                      <td>
                        <input type="checkbox" checked={selectedIds.has(doc._id)} onChange={() => toggleSelect(doc._id)} />
                      </td>
                      <td>
                        <span className="doc-list-name">
                          <span className="doc-list-icon" style={{ background: `${color}22`, color }}><BookOpen size={15} /></span>
                          <span>{doc.title}</span>
                        </span>
                      </td>
                      <td>
                        {doc.category && <span className="badge" style={{ background: `${color}22`, color }}>{DOCUMENT_CATEGORY_LABELS[doc.category]}</span>}
                      </td>
                      <td>
                        <DocActions doc={doc} justify="start" onPreview={setPreviewDoc} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {previewDoc && (
        <DocumentPreviewModal
          title={previewDoc.name || previewDoc.title}
          fileUrl={previewDoc.fileUrl}
          fileFormat={previewDoc.fileFormat}
          downloadHref={downloadUrl(previewDoc)}
          onClose={() => setPreviewDoc(null)}
          themed
        />
      )}
    </>
  );
}
