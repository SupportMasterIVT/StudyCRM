import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FileEdit } from 'lucide-react';
import { listEditRequests, approveEditRequest, rejectEditRequest } from '../api/editRequests';
import { confirmActionToast, confirmDeleteToast } from '../utils/confirmDeleteToast';

const FIELD_LABELS = {
  name: 'Full Name', email: 'Email', phone: 'Phone', altPhone: 'Alternate Phone', altEmail: 'Alternate Email',
  city: 'City', areaSociety: 'Area / Society', state: 'State', dob: 'Date of Birth', gender: 'Gender',
  targetCountry1: 'Target Country 1', additionalTargetCountries: 'Additional Target Countries', targetIntake: 'Target Intake',
  targetCourseLevel: 'Target Course Level', targetField: 'Target Field', budgetRange: 'Budget Range',
  parentName: 'Parent Name', parentMobile: 'Parent Mobile', parentEmail: 'Parent Email',
};

const STATUS_TABS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'all', label: 'All' },
];

// Addendum, 2026-07-30 — admin review queue for LeadEditRequest tickets (an
// Agent/Partner requesting a correction to a lead they can't edit directly).
export default function EditRequestQueue() {
  const [status, setStatus] = useState('pending');
  const [requests, setRequests] = useState(null);
  const [busyId, setBusyId] = useState(null);

  function load() {
    listEditRequests(status).then((data) => setRequests(data.editRequests));
  }

  useEffect(load, [status]);

  async function handleApprove(request) {
    confirmActionToast(
      `Apply this correction to "${request.lead?.name}"?`,
      { confirmLabel: 'Approve' },
      async () => {
        setBusyId(request._id);
        try {
          await approveEditRequest(request._id);
          toast.success('Edit request approved and applied');
          load();
        } catch (err) {
          toast.error(err.response?.data?.error || 'Approve failed');
        } finally {
          setBusyId(null);
        }
      }
    );
  }

  async function handleReject(request) {
    confirmDeleteToast(`Reject this edit request for "${request.lead?.name}"?`, async () => {
      setBusyId(request._id);
      try {
        await rejectEditRequest(request._id);
        toast.success('Edit request rejected');
        load();
      } catch (err) {
        toast.error(err.response?.data?.error || 'Reject failed');
      } finally {
        setBusyId(null);
      }
    });
  }

  return (
    <div className="section-card">
      <div className="section-header">
        <h3>Lead Edit Requests</h3>
      </div>
      <div className="filter-bar">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            className={`filter-btn ${status === tab.value ? 'active' : ''}`}
            onClick={() => setStatus(tab.value)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Lead</th>
              <th>Requested By</th>
              <th>Requested Changes</th>
              <th>Reason</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {requests?.length === 0 && (
              <tr>
                <td colSpan={6}>
                  <div className="empty-state">
                    <div className="icon"><FileEdit size={40} /></div>
                    <h3>No requests here</h3>
                    <p>Nothing matches this filter.</p>
                  </div>
                </td>
              </tr>
            )}
            {requests?.map((req) => (
              <tr key={req._id}>
                <td>
                  {req.lead ? (
                    <Link to={`/leads/${req.lead._id}`}><strong>{req.lead.name}</strong></Link>
                  ) : (
                    <span style={{ color: 'var(--fg-muted)' }}>Lead removed</span>
                  )}
                  <div style={{ fontSize: '0.6875rem', color: 'var(--fg-muted)' }}>{req.lead?.leadCode}</div>
                </td>
                <td>
                  {req.requestedBy?.name}
                  <div style={{ fontSize: '0.6875rem', color: 'var(--fg-muted)' }}>
                    {req.requestedBy?.orgName} ({req.requestedBy?.role})
                  </div>
                </td>
                <td style={{ fontSize: '0.75rem' }}>
                  {Object.entries(req.requestedChanges || {}).map(([field, value]) => (
                    <div key={field}>
                      <strong>{FIELD_LABELS[field] || field}:</strong> {String(value ?? '—')}
                    </div>
                  ))}
                </td>
                <td style={{ fontSize: '0.75rem', maxWidth: 220 }}>{req.reason}</td>
                <td>
                  <span
                    className={`badge ${
                      req.status === 'pending' ? 'badge-contacted' : req.status === 'approved' ? 'badge-enrolled' : 'badge-lost'
                    }`}
                  >
                    {req.status}
                  </span>
                </td>
                <td>
                  {req.status === 'pending' ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={busyId === req._id}
                        onClick={() => handleApprove(req)}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={busyId === req._id}
                        onClick={() => handleReject(req)}
                      >
                        Reject
                      </button>
                    </div>
                  ) : (
                    <span style={{ fontSize: '0.75rem', color: 'var(--fg-muted)' }}>
                      {req.reviewedBy?.name ? `by ${req.reviewedBy.name}` : '—'}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
