import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { X, FileX, FileText, Search } from 'lucide-react';
import {
  listDocuments,
  uploadDocument,
  bulkUploadDocuments,
  bulkDownloadDocuments,
  replaceDocumentFile,
  updateDocumentMeta,
  deleteDocument,
} from '../api/documents';
import { useCounts } from '../context/CountsContext';
import { DOCUMENT_CATEGORY_LABELS, DOCUMENT_CATEGORY_FILTERS } from '../constants/documentCategories';
import ViewToggle from '../components/ViewToggle';
import DocumentPreviewModal from '../components/DocumentPreviewModal';
import { downloadUrl, printDocument } from '../utils/documentActions';
import { confirmDeleteToast } from '../utils/confirmDeleteToast';

function UploadModal({ onClose, onUploaded }) {
  const [form, setForm] = useState({ title: '', description: '', category: 'brochure', staffOnly: false, file: null });
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.file) {
      setError('Choose a file to upload');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('title', form.title);
      fd.append('description', form.description);
      fd.append('category', form.category);
      fd.append('staffOnly', String(form.staffOnly));
      fd.append('file', form.file);
      await uploadDocument(fd);
      onUploaded();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <h2>Upload Document</h2>
          <button type="button" className="modal-close" onClick={onClose}><X size={16} /></button>
        </div>
        {error && <p className="mb-3 rounded px-3 py-2 text-sm" style={{ background: 'var(--destructive-light)', color: 'var(--destructive)' }}>{error}</p>}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Title</label>
            <input className="form-input" required value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
          </div>
          <div className="form-group">
            <label>Category</label>
            <select
              className="form-input"
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value, staffOnly: e.target.value === 'counselling_sheet' }))}
            >
              {Object.entries(DOCUMENT_CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm mb-3">
            <input
              type="checkbox"
              checked={form.staffOnly}
              onChange={(e) => setForm((f) => ({ ...f, staffOnly: e.target.checked }))}
            />
            Staff only (hidden from students)
          </label>
          <div className="form-group">
            <label>Description</label>
            <input className="form-input" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
          </div>
          <div className="form-group">
            <label>File</label>
            <input type="file" className="w-full" required onChange={(e) => setForm((f) => ({ ...f, file: e.target.files[0] }))} />
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={uploading}>
              {uploading ? 'Uploading…' : 'Upload'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function BulkUploadModal({ onClose, onUploaded }) {
  const [category, setCategory] = useState('brochure');
  const [staffOnly, setStaffOnly] = useState(false);
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    if (files.length === 0) {
      setError('Choose at least one file');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('category', category);
      fd.append('staffOnly', String(staffOnly));
      files.forEach((file) => fd.append('files', file));
      const data = await bulkUploadDocuments(fd);
      setResult(data);
      onUploaded();
    } catch (err) {
      setError(err.response?.data?.error || 'Bulk upload failed');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ width: 560 }}>
        <div className="modal-header">
          <h2>Bulk Upload</h2>
          <button type="button" className="modal-close" onClick={onClose}><X size={16} /></button>
        </div>

        {error && <p className="mb-3 rounded px-3 py-2 text-sm" style={{ background: 'var(--destructive-light)', color: 'var(--destructive)' }}>{error}</p>}

        {!result && (
          <form onSubmit={handleSubmit}>
            <p className="text-sm text-(--fg-secondary) mb-4">
              Upload multiple files at once into a single category. Each file's title is
              taken from its filename.
            </p>
            <div className="form-group">
              <label>Category</label>
              <select
                className="form-input"
                value={category}
                onChange={(e) => { setCategory(e.target.value); setStaffOnly(e.target.value === 'counselling_sheet'); }}
              >
                {Object.entries(DOCUMENT_CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm mb-3">
              <input type="checkbox" checked={staffOnly} onChange={(e) => setStaffOnly(e.target.checked)} />
              Staff only (hidden from students)
            </label>
            <div className="form-group">
              <label>Files</label>
              <input type="file" className="w-full" multiple required onChange={(e) => setFiles(Array.from(e.target.files))} />
              {files.length > 0 && <p className="text-xs text-(--fg-muted) mt-1">{files.length} file(s) selected</p>}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={uploading}>
                {uploading ? 'Uploading…' : `Upload ${files.length || ''}`}
              </button>
            </div>
          </form>
        )}

        {result && (
          <div>
            <p className="text-sm mb-2">
              <strong style={{ color: 'var(--accent)' }}>{result.created.length}</strong> file(s) uploaded.
            </p>
            {result.failed.length > 0 && (
              <div className="text-sm mb-1" style={{ color: 'var(--destructive)' }}>
                {result.failed.length} failed:
                <ul className="mt-1" style={{ paddingLeft: 18 }}>
                  {result.failed.map((f) => (
                    <li key={f.filename}>{f.filename} — {f.error}</li>
                  ))}
                </ul>
              </div>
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

function DocActions({ doc, justify = 'center', onPreview }) {
  return (
    <div className={`flex items-center gap-3 text-xs ${justify === 'center' ? 'justify-center' : ''}`}>
      <button type="button" className="link-btn" onClick={() => onPreview(doc)}>Preview</button>
      <a href={downloadUrl(doc)} target="_blank" rel="noreferrer" className="link-btn">Download</a>
      <button type="button" className="link-btn" onClick={() => printDocument(doc)}>Print</button>
    </div>
  );
}

function CategoryTagsEditor({ doc, editingId, categoriesDraft, setCategoriesDraft, startEditing, saveCategories, onToggleStaffOnly, justify = 'center' }) {
  const alignClass = justify === 'center' ? 'items-center' : 'items-start';
  return (
    <div className={`flex flex-col gap-1 ${alignClass}`}>
      <label className="flex items-center gap-1 text-xs" style={{ cursor: 'pointer' }}>
        <input type="checkbox" checked={!!doc.staffOnly} onChange={() => onToggleStaffOnly(doc)} />
        Staff only
      </label>
      {editingId === doc._id ? (
        <input
          autoFocus
          className="form-input"
          style={{ fontSize: '0.6875rem', padding: '4px 8px' }}
          value={categoriesDraft}
          onChange={(e) => setCategoriesDraft(e.target.value)}
          onBlur={() => saveCategories(doc)}
          onKeyDown={(e) => e.key === 'Enter' && saveCategories(doc)}
          placeholder="categories, comma-separated"
        />
      ) : (
        !doc.staffOnly && (
          <div className={`flex flex-wrap gap-1 cursor-pointer ${justify === 'center' ? 'justify-center' : ''}`} onClick={() => startEditing(doc)}>
            {doc.categories.length === 0 && <span className="badge badge-new">All students</span>}
            {doc.categories.map((c) => (
              <span key={c} className="badge badge-new">{c}</span>
            ))}
          </div>
        )
      )}
    </div>
  );
}

export default function Documents() {
  const { refresh: refreshCounts } = useCounts();
  const [documents, setDocuments] = useState(null);
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('grid');
  const [modalOpen, setModalOpen] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [categoriesDraft, setCategoriesDraft] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [updatingVisibility, setUpdatingVisibility] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [previewDoc, setPreviewDoc] = useState(null);

  const query = search.trim().toLowerCase();
  const filteredDocuments = documents?.filter((doc) => !query || doc.title.toLowerCase().includes(query));

  function load() {
    listDocuments(category).then((data) => setDocuments(data.documents));
  }

  useEffect(load, [category]);
  useEffect(() => setSelectedIds(new Set()), [category]);

  function toggleSelect(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function loadAndRefreshCounts() {
    load();
    refreshCounts();
  }

  async function handleReplace(id, file) {
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    await replaceDocumentFile(id, fd);
    load();
  }

  function startEditing(doc) {
    setEditingId(doc._id);
    setCategoriesDraft(doc.categories.join(', '));
  }

  async function saveCategories(doc) {
    const categories = categoriesDraft.split(',').map((c) => c.trim()).filter(Boolean);
    await updateDocumentMeta(doc._id, { categories });
    setEditingId(null);
    load();
  }

  async function toggleStaffOnly(doc) {
    await updateDocumentMeta(doc._id, { staffOnly: !doc.staffOnly });
    load();
  }

  // Lets already-uploaded files be marked staff-only (or reverted) after the fact, in
  // bulk, reusing the same selection checkboxes "Download Selected" already uses --
  // no need to run a migration script for future corrections like this.
  async function handleBulkStaffOnly(value) {
    setUpdatingVisibility(true);
    try {
      await Promise.all(Array.from(selectedIds).map((id) => updateDocumentMeta(id, { staffOnly: value })));
      setSelectedIds(new Set());
      load();
      toast.success(value ? 'Marked staff only' : 'Marked visible to all students');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Update failed');
    } finally {
      setUpdatingVisibility(false);
    }
  }

  function handleDelete(doc) {
    confirmDeleteToast(`Delete "${doc.title}"? This can't be undone.`, async () => {
      await deleteDocument(doc._id);
      loadAndRefreshCounts();
      toast.success('Document deleted');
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
    <div className="section-card">
      <div className="section-header">
        <h3>Document Library</h3>
        <div className="flex gap-2">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setBulkModalOpen(true)}>Bulk Upload</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setModalOpen(true)}>+ Upload</button>
        </div>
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
          <div className="flex gap-2 ml-auto">
            <button type="button" className="btn btn-secondary btn-sm" disabled={updatingVisibility} onClick={() => handleBulkStaffOnly(true)}>
              Mark Staff Only
            </button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={updatingVisibility} onClick={() => handleBulkStaffOnly(false)}>
              Mark Visible to All
            </button>
            <button type="button" className="btn btn-primary btn-sm" disabled={downloading} onClick={handleDownloadSelected}>
              {downloading ? 'Zipping…' : `Download Selected (${selectedIds.size})`}
            </button>
          </div>
        ) : (
          category && (
            <button type="button" className="btn btn-secondary btn-sm ml-auto" disabled={downloading} onClick={handleDownloadAll}>
              {downloading ? 'Zipping…' : 'Download All'}
            </button>
          )
        )}
        <ViewToggle value={viewMode} onChange={setViewMode} className={selectedIds.size > 0 || category ? '' : 'ml-auto'} />
      </div>

      {documents === null && <div className="empty-state"><p>Loading…</p></div>}
      {documents && filteredDocuments.length === 0 && (
        <div className="empty-state">
          <div className="icon"><FileX size={40} /></div>
          <h3>
            {query
              ? `No documents matching "${search.trim()}"`
              : `No documents ${category ? `in ${DOCUMENT_CATEGORY_LABELS[category]}` : 'uploaded yet'}`}
          </h3>
          {!query && <p>Upload brochures and guides for students to browse.</p>}
        </div>
      )}

      {viewMode === 'grid' && (
        <div className="doc-grid">
          {filteredDocuments?.map((doc) => (
            <div key={doc._id} className="doc-card">
              <input
                type="checkbox"
                className="doc-select"
                checked={selectedIds.has(doc._id)}
                onChange={() => toggleSelect(doc._id)}
                title="Select for bulk download"
              />
              <div className="doc-icon"><FileText size={20} /></div>
              <div className="doc-name">{doc.title}</div>
              <div className="doc-meta">{doc.uploadedBy?.name}</div>

              {doc.category && (
                <div className="mt-1">
                  <span className="badge badge-new">{DOCUMENT_CATEGORY_LABELS[doc.category]}</span>
                </div>
              )}

              <div className="mt-2">
                <DocActions doc={doc} justify="center" onPreview={setPreviewDoc} />
              </div>

              <div className="mt-2">
                <CategoryTagsEditor
                  doc={doc}
                  editingId={editingId}
                  categoriesDraft={categoriesDraft}
                  setCategoriesDraft={setCategoriesDraft}
                  startEditing={startEditing}
                  saveCategories={saveCategories}
                  onToggleStaffOnly={toggleStaffOnly}
                  justify="center"
                />
              </div>

              <div className="flex items-center justify-center gap-3 mt-3 text-xs">
                <label style={{ color: 'var(--primary)', cursor: 'pointer' }}>
                  Replace
                  <input type="file" className="hidden" onChange={(e) => handleReplace(doc._id, e.target.files[0])} />
                </label>
                <button type="button" onClick={() => handleDelete(doc)} style={{ color: 'var(--destructive)', cursor: 'pointer' }}>
                  Delete
                </button>
              </div>
            </div>
          ))}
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
                <th>Actions</th>
                <th>Visible to</th>
                <th>Uploaded By</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredDocuments?.map((doc) => (
                <tr key={doc._id} className="doc-list-row" style={{ cursor: 'default' }}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(doc._id)}
                      onChange={() => toggleSelect(doc._id)}
                    />
                  </td>
                  <td>
                    <span className="doc-list-name">
                      <span className="doc-list-icon"><FileText size={15} /></span>
                      <span>{doc.title}</span>
                    </span>
                  </td>
                  <td>
                    {doc.category && <span className="badge badge-new">{DOCUMENT_CATEGORY_LABELS[doc.category]}</span>}
                  </td>
                  <td>
                    <DocActions doc={doc} justify="start" onPreview={setPreviewDoc} />
                  </td>
                  <td>
                    <CategoryTagsEditor
                      doc={doc}
                      editingId={editingId}
                      categoriesDraft={categoriesDraft}
                      setCategoriesDraft={setCategoriesDraft}
                      startEditing={startEditing}
                      saveCategories={saveCategories}
                      onToggleStaffOnly={toggleStaffOnly}
                      justify="start"
                    />
                  </td>
                  <td>{doc.uploadedBy?.name}</td>
                  <td>
                    <div className="flex items-center gap-3 text-xs">
                      <label style={{ color: 'var(--primary)', cursor: 'pointer' }}>
                        Replace
                        <input type="file" className="hidden" onChange={(e) => handleReplace(doc._id, e.target.files[0])} />
                      </label>
                      <button type="button" onClick={() => handleDelete(doc)} style={{ color: 'var(--destructive)', cursor: 'pointer' }}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && <UploadModal onClose={() => setModalOpen(false)} onUploaded={loadAndRefreshCounts} />}
      {bulkModalOpen && <BulkUploadModal onClose={() => setBulkModalOpen(false)} onUploaded={loadAndRefreshCounts} />}
      {previewDoc && (
        <DocumentPreviewModal
          title={previewDoc.title}
          fileUrl={previewDoc.fileUrl}
          fileFormat={previewDoc.fileFormat}
          downloadHref={downloadUrl(previewDoc)}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </div>
  );
}
