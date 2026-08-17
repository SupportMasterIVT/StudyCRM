import { useEffect, useState } from 'react';
import { ClipboardList, GraduationCap, History } from 'lucide-react';
import { getMyApplications, getMyActivity } from '../api/students';
import { APPLICATION_STATUS_CLASSES } from '../components/ApplicationStatusBadge';

function formatDate(d) {
  return new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function StudentApplications() {
  const [applications, setApplications] = useState(null);
  const [activity, setActivity] = useState(null);

  useEffect(() => {
    getMyApplications().then((data) => setApplications(data.applications));
    getMyActivity().then((data) => setActivity(data.activity));
  }, []);

  return (
    <>
      <h1 className="sp-page-title"><ClipboardList size={20} color="var(--sp-primary)" /> My Applications</h1>

      {applications === null && <p className="text-sm" style={{ color: 'var(--sp-fg-muted)' }}>Loading…</p>}
      {applications?.length === 0 && (
        <div className="empty-state">
          <div className="icon"><ClipboardList size={40} /></div>
          <h3>No applications yet</h3>
          <p>Once a counsellor starts an application on your behalf, it'll show up here.</p>
        </div>
      )}

      {applications?.length > 0 && (
        <div className="flex flex-col gap-4">
          {applications.map((app) => (
            <div key={app._id} className="section-card" style={{ margin: 0 }}>
              <div style={{ padding: '18px 22px' }}>
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  <GraduationCap size={16} color="var(--sp-primary)" />
                  <span className="font-medium">{app.targetUniversity || 'University not set'}</span>
                  <span className={`badge ${APPLICATION_STATUS_CLASSES[app.status] || 'badge-lost'}`}>
                    {app.statusLabel}
                  </span>
                  {app.isChosen && <span className="badge badge-enrolled">Chosen</span>}
                </div>
                <p className="text-sm" style={{ color: 'var(--sp-fg-muted)' }}>
                  {[app.targetCourse, app.intake, app.destinationCountry].filter(Boolean).join(' · ') || 'Details to be added'}
                </p>
                {(app.offerDate || app.offerDeadline) && (
                  <p className="text-xs mt-1.5" style={{ color: 'var(--sp-fg-muted)' }}>
                    {app.offerType && `${app.offerType} offer`}
                    {app.offerDate && ` · Offer date: ${formatDate(app.offerDate)}`}
                    {app.offerDeadline && ` · Deadline: ${formatDate(app.offerDeadline)}`}
                  </p>
                )}
                {app.depositPaid && (
                  <p className="text-xs mt-1" style={{ color: 'var(--sp-fg-muted)' }}>
                    Deposit paid{app.depositDate && ` on ${formatDate(app.depositDate)}`}
                  </p>
                )}
                {app.casI20CoeRef && (
                  <p className="text-xs mt-1" style={{ color: 'var(--sp-fg-muted)' }}>
                    CAS / I-20 / CoE: {app.casI20CoeRef}
                    {app.casI20CoeDate && ` (${formatDate(app.casI20CoeDate)})`}
                  </p>
                )}
                {app.documentChecklist?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {app.documentChecklist.map((doc, i) => (
                      <span key={i} className="badge badge-new">{doc.name}: {doc.status}</span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {activity?.length > 0 && (
        <div className="section-card">
          <div className="section-header">
            <h3 className="flex items-center gap-2"><History size={16} /> Recent Activity</h3>
          </div>
          <div style={{ padding: '4px 20px 16px' }}>
            {activity.map((entry, i) => (
              <div key={i} className="pending-item">
                <span className="pending-item-label"><History size={15} color="var(--sp-primary)" /> {entry.message}</span>
                <span className="pending-pill">{formatDate(entry.date)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
