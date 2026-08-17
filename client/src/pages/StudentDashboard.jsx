import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  GraduationCap, AlertCircle, FileCheck, PartyPopper, Sparkles, UploadCloud,
  BookOpen, Eye, Download, ArrowRight, UserCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { listDocuments } from '../api/documents';
import { getMyDashboard, getMyDocuments, uploadMyDocument } from '../api/students';
import ApplicationStepper from '../components/ApplicationStepper';
import DocumentPreviewModal from '../components/DocumentPreviewModal';
import { DOCUMENT_CATEGORY_LABELS, DOCUMENT_CATEGORY_COLORS } from '../constants/documentCategories';
import { downloadUrl } from '../utils/documentActions';

// The Dashboard tab: hero, at-a-glance stats, application progress, pending actions +
// a quick ad-hoc upload widget, and a preview of the resource library (full library
// lives on the Documents tab — see StudentDocuments.jsx).
export default function StudentDashboard() {
  const { auth } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [myDocuments, setMyDocuments] = useState(null);
  const [resources, setResources] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [adHocName, setAdHocName] = useState('');
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    getMyDashboard().then(setDashboard);
    listDocuments('').then((data) => setResources(data.documents.slice(0, 8)));
  }, []);

  useEffect(() => {
    if (!dashboard?.hasLead) return;
    getMyDocuments().then((data) => setMyDocuments(data.documents));
  }, [dashboard?.hasLead]);

  async function handleQuickUpload(file) {
    if (!file || !adHocName.trim()) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('name', adHocName.trim());
      await uploadMyDocument(formData);
      setAdHocName('');
      getMyDocuments().then((data) => setMyDocuments(data.documents));
      toast.success('Document uploaded');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  const verifiedDocsCount = myDocuments ? myDocuments.filter((d) => d.status === 'Verified').length : null;
  const pendingCount = dashboard?.pendingItems?.length ?? 0;
  const firstName = auth?.user?.name?.split(' ')[0];

  return (
    <>
      <section className="sp-hero">
        <div className="sp-hero-inner">
          <div>
            <span className="sp-hero-badge">{dashboard?.hasLead ? dashboard.stageBadge : 'Getting Started'}</span>
            <h1>Welcome back, <span className="sp-gradient-text">{firstName}!</span></h1>
            <p>
              Explore brochures, guides, and resources for your study abroad journey.
              {dashboard?.hasLead ? '' : " You're currently at the beginning of your application process."}
            </p>
          </div>
          {dashboard?.hasLead ? (
            <Link to="/student/applications" className="btn btn-primary flex items-center gap-2">
              View Applications <ArrowRight size={16} />
            </Link>
          ) : (
            <Link to="/student/profile" className="btn btn-primary flex items-center gap-2">
              Complete My Profile <ArrowRight size={16} />
            </Link>
          )}
        </div>
      </section>

      {dashboard?.hasLead && (
        <section className="stats-grid" style={{ marginBottom: 0 }}>
          <div className="stat-card">
            <div className="stat-header">
              <div className="sp-icon-box lg" style={{ background: 'var(--sp-primary-light)', color: 'var(--sp-primary)' }}>
                <GraduationCap size={24} />
              </div>
            </div>
            <div className="stat-label">Application Stage</div>
            <div className="stat-value" style={{ fontSize: '1.25rem' }}>{dashboard.stageBadge}</div>
          </div>
          <div className={`stat-card sp-stat-card ${pendingCount > 0 ? 'urgent' : ''}`}>
            <div className="stat-header">
              <div className="sp-icon-box lg" style={{ background: 'var(--sp-error-bg)', color: 'var(--sp-error)' }}>
                <AlertCircle size={24} />
              </div>
            </div>
            <div className="stat-label">Pending Items</div>
            <div className="stat-value">{pendingCount} {pendingCount === 1 ? 'Action' : 'Actions'}</div>
          </div>
          <div className="stat-card">
            <div className="stat-header">
              <div className="sp-icon-box lg" style={{ background: 'var(--sp-tertiary-light)', color: 'var(--sp-tertiary)' }}>
                <FileCheck size={24} />
              </div>
            </div>
            <div className="stat-label">Documents Verified</div>
            <div className="stat-value">
              {verifiedDocsCount !== null ? `${verifiedDocsCount} / ${myDocuments.length}` : '…'}
            </div>
          </div>
        </section>
      )}

      {dashboard && !dashboard.hasLead && (
        <section className="section-card">
          <div style={{ padding: 24 }} className="flex items-center gap-4 flex-wrap">
            <div className="sp-icon-box lg" style={{ background: 'linear-gradient(135deg,var(--sp-primary),var(--sp-tertiary))', color: 'white' }}>
              <Sparkles size={22} />
            </div>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div className="font-semibold mb-1">Your journey starts here</div>
              <p className="text-sm" style={{ color: 'var(--sp-fg-muted)' }}>
                A counsellor will reach out soon to guide your application. Meanwhile, complete your
                profile and browse study resources below.
              </p>
            </div>
            <Link to="/student/profile" className="btn btn-primary btn-sm flex items-center gap-1.5">
              <UserCircle size={15} /> Complete My Profile
            </Link>
          </div>
        </section>
      )}

      {dashboard?.hasLead && (
        <section className="section-card">
          <div className="section-header">
            <h3 className="flex items-center gap-2"><GraduationCap size={16} /> Application Progress</h3>
          </div>
          <div style={{ padding: '32px 24px 20px' }}>
            <ApplicationStepper steps={dashboard.progressSteps} />
          </div>
        </section>
      )}

      {dashboard?.hasLead && (
        <section className="sp-row-2-1">
          <div className="flex flex-col gap-3">
            <h2 className="sp-page-title" style={{ fontSize: '1.125rem' }}><AlertCircle size={18} color="var(--sp-error)" /> Pending Actions</h2>
            <div className="section-card">
              <div style={{ padding: 16 }}>
                {pendingCount === 0 ? (
                  <p className="text-sm flex items-center gap-2" style={{ color: 'var(--sp-fg-muted)', padding: '12px 0' }}>
                    <PartyPopper size={16} /> Nothing pending right now — you're all caught up!
                  </p>
                ) : (
                  dashboard.pendingItems.map((item, i) => (
                    <div key={i} className="sp-action-row">
                      <div className="flex items-center gap-3">
                        <div className="sp-icon-box sm" style={{ background: 'var(--sp-error-bg)', color: 'var(--sp-error)' }}>
                          <AlertCircle size={16} />
                        </div>
                        <span className="label">{item.label}</span>
                      </div>
                      <span className="sp-pill error">{item.status}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <h2 className="sp-page-title" style={{ fontSize: '1.125rem' }}><UploadCloud size={18} color="var(--sp-primary)" /> Quick Upload</h2>
            <input
              type="text"
              className="form-input"
              placeholder="Document name (e.g. Bank statement)"
              value={adHocName}
              onChange={(e) => setAdHocName(e.target.value)}
            />
            <label className="sp-upload-drop" style={{ cursor: adHocName.trim() ? 'pointer' : 'not-allowed', opacity: adHocName.trim() ? 1 : 0.6 }}>
              <div className="icon"><UploadCloud size={26} /></div>
              <p className="font-medium text-sm">{uploading ? 'Uploading…' : 'Click to choose a file'}</p>
              <p className="text-xs" style={{ color: 'var(--sp-fg-muted)' }}>
                {adHocName.trim() ? 'PDF, JPG or PNG' : 'Name your document above first'}
              </p>
              <input
                type="file"
                style={{ display: 'none' }}
                disabled={!adHocName.trim() || uploading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) handleQuickUpload(file);
                }}
              />
            </label>
          </div>
        </section>
      )}

      <section className="flex flex-col gap-4">
        <div className="flex items-end justify-between" style={{ borderBottom: '1px solid var(--sp-border)', paddingBottom: 12 }}>
          <h2 className="sp-page-title"><BookOpen size={18} color="var(--sp-primary)" /> Resources &amp; Brochures</h2>
          <Link to="/student/documents" className="flex items-center gap-1 text-sm font-medium" style={{ color: 'var(--sp-primary)' }}>
            View All <ArrowRight size={14} />
          </Link>
        </div>
        {resources === null && <p className="text-sm" style={{ color: 'var(--sp-fg-muted)' }}>Loading…</p>}
        {resources?.length === 0 && <p className="text-sm" style={{ color: 'var(--sp-fg-muted)' }}>No resources available yet.</p>}
        <div className="sp-resource-grid">
          {resources?.map((doc) => {
            const color = DOCUMENT_CATEGORY_COLORS[doc.category] || '#667eea';
            return (
              <div key={doc._id} className="sp-resource-card">
                <div className="sp-resource-tile" style={{ color }}>
                  <BookOpen size={32} />
                </div>
                <div>
                  <div className="sp-resource-name">{doc.title}</div>
                  {doc.category && (
                    <span className="sp-resource-chip" style={{ background: `${color}22`, color }}>
                      {DOCUMENT_CATEGORY_LABELS[doc.category]}
                    </span>
                  )}
                </div>
                <div className="sp-resource-actions">
                  <button type="button" className="link-btn flex items-center gap-1" onClick={() => setPreviewDoc(doc)}>
                    <Eye size={13} /> Preview
                  </button>
                  <a href={downloadUrl(doc)} target="_blank" rel="noreferrer" className="link-btn" style={{ color: 'var(--sp-primary)' }}>
                    <Download size={14} />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {previewDoc && (
        <DocumentPreviewModal
          title={previewDoc.title}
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
