import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { GraduationCap } from 'lucide-react';
import { listStudents, updateStudentStatus } from '../api/students';
import { confirmActionToast } from '../utils/confirmDeleteToast';

// Chunk 30a — admin Student Management. No create/edit form: accounts are
// auto-provisioned on lead intake (server/services/studentProvisioning.js), this page
// only lists them and toggles access. Deactivated accounts stay in the list (isActive
// only, deletedAt untouched) so access is reversible, not destructive.
export default function Students() {
  const [students, setStudents] = useState(null);
  const [busyId, setBusyId] = useState(null);

  function load() {
    listStudents().then((data) => setStudents(data.students));
  }

  useEffect(load, []);

  async function handleDeactivate(student) {
    confirmActionToast(
      `Deactivate ${student.name}'s student portal access?`,
      { confirmLabel: 'Deactivate', danger: true },
      async () => {
        setBusyId(student._id);
        try {
          await updateStudentStatus(student._id, false);
          toast.success(`${student.name} deactivated`);
          load();
        } catch (err) {
          toast.error(err.response?.data?.error || 'Deactivate failed');
        } finally {
          setBusyId(null);
        }
      }
    );
  }

  async function handleReactivate(student) {
    confirmActionToast(
      `Reactivate ${student.name}'s student portal access?`,
      { confirmLabel: 'Reactivate' },
      async () => {
        setBusyId(student._id);
        try {
          await updateStudentStatus(student._id, true);
          toast.success(`${student.name} reactivated`);
          load();
        } catch (err) {
          toast.error(err.response?.data?.error || 'Reactivate failed');
        } finally {
          setBusyId(null);
        }
      }
    );
  }

  return (
    <div className="section-card">
      <div className="section-header">
        <h3>Students</h3>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Linked Lead</th>
              <th>Status</th>
              <th>Created</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {students?.length === 0 && (
              <tr>
                <td colSpan={6}>
                  <div className="empty-state">
                    <div className="icon"><GraduationCap size={40} /></div>
                    <h3>No students yet</h3>
                    <p>Student portal accounts are provisioned automatically when a lead is created.</p>
                  </div>
                </td>
              </tr>
            )}
            {students?.map((student) => (
              <tr key={student._id}>
                <td><strong>{student.name}</strong></td>
                <td style={{ fontSize: '0.75rem' }}>{student.email}</td>
                <td>{student.lead ? `${student.lead.name} (${student.lead.leadCode})` : '—'}</td>
                <td>
                  <span className={`badge ${student.isActive ? 'badge-qualified' : 'badge-lost'}`}>
                    {student.isActive ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td>{new Date(student.createdAt).toLocaleDateString()}</td>
                <td>
                  {student.isActive ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busyId === student._id}
                      onClick={() => handleDeactivate(student)}
                    >
                      Deactivate
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busyId === student._id}
                      onClick={() => handleReactivate(student)}
                    >
                      Reactivate
                    </button>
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
