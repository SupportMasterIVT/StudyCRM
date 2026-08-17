import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { UserCheck } from 'lucide-react';
import { listPendingApprovals, approveAccount, rejectAccount } from '../api/counselors';
import { confirmActionToast, confirmDeleteToast } from '../utils/confirmDeleteToast';

const ROLE_LABELS = { agent: 'Agent', partner: 'Partner' };

// Addendum, 2026-07-30 — admin review queue for self-service Agent/Partner signups
// (15_BLUEPRINT_ALERTS_ROLES.md). Every account here starts pending_approval and
// cannot log in until approved or is permanently blocked once rejected.
export default function PendingApprovals() {
  const [pending, setPending] = useState(null);
  const [busyId, setBusyId] = useState(null);

  function load() {
    listPendingApprovals().then((data) => setPending(data.pending));
  }

  useEffect(load, []);

  async function handleApprove(account) {
    confirmActionToast(
      `Approve ${account.name} (${ROLE_LABELS[account.role]})? They'll be able to log in immediately.`,
      { confirmLabel: 'Approve' },
      async () => {
        setBusyId(account._id);
        try {
          await approveAccount(account._id);
          toast.success(`${account.name} approved`);
          load();
        } catch (err) {
          toast.error(err.response?.data?.error || 'Approve failed');
        } finally {
          setBusyId(null);
        }
      }
    );
  }

  async function handleReject(account) {
    confirmDeleteToast(`Reject ${account.name}'s signup? They will not be able to log in.`, async () => {
      setBusyId(account._id);
      try {
        await rejectAccount(account._id);
        toast.success(`${account.name} rejected`);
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
        <h3>Pending Agent / Partner Approvals</h3>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Organization</th>
              <th>Contact</th>
              <th>Signed Up</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {pending?.length === 0 && (
              <tr>
                <td colSpan={6}>
                  <div className="empty-state">
                    <div className="icon"><UserCheck size={40} /></div>
                    <h3>Nothing pending</h3>
                    <p>No Agent/Partner signups are awaiting approval.</p>
                  </div>
                </td>
              </tr>
            )}
            {pending?.map((account) => (
              <tr key={account._id}>
                <td><strong>{account.name}</strong></td>
                <td>
                  <span className={`badge ${account.role === 'agent' ? 'badge-contacted' : 'badge-qualified'}`}>
                    {ROLE_LABELS[account.role]}
                  </span>
                </td>
                <td>{account.orgName || '—'}</td>
                <td style={{ fontSize: '0.75rem' }}>
                  {account.email}
                  <br />
                  <span style={{ color: 'var(--fg-muted)' }}>{account.phone || '—'}</span>
                </td>
                <td>{new Date(account.createdAt).toLocaleDateString()}</td>
                <td>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busyId === account._id}
                      onClick={() => handleApprove(account)}
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busyId === account._id}
                      onClick={() => handleReject(account)}
                    >
                      Reject
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
