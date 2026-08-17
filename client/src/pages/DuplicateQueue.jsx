import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { GitMerge, Users } from 'lucide-react';
import { listDuplicateQueue, compareMerge, mergeLeads, resolveDuplicate } from '../api/duplicates';
import { confirmDeleteToast } from '../utils/confirmDeleteToast';

const FIELD_LABELS = {
  name: 'Full Name',
  email: 'Email',
  phone: 'Phone',
  altPhone: 'Alternate Phone',
  altEmail: 'Alternate Email',
  dob: 'Date of Birth',
  gender: 'Gender',
  city: 'City',
  areaSociety: 'Area / Society',
  state: 'State',
  highestQualification: 'Highest Qualification',
  qualificationSpecialization: 'Specialization',
  passingYear: 'Passing Year',
  targetCountry1: 'Target Country 1',
  additionalTargetCountries: 'Additional Target Countries',
  targetIntake: 'Target Intake',
  targetCourseLevel: 'Target Course Level',
  targetField: 'Target Field',
  budgetRange: 'Budget Range',
  parentName: 'Parent Name',
  parentMobile: 'Parent Mobile',
  parentEmail: 'Parent Email',
  acquisitionSource: 'Source',
  sourceDetail: 'Source Detail',
  campaignEvent: 'Campaign / Event',
  nextAction: 'Next Action',
  nextFollowUpDate: 'Next Follow-up Date',
  priority: 'Priority',
  assignedTo: 'Assigned To',
};

function displayValue(value) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object' && value.name) return value.name; // populated assignedTo
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) return new Date(value).toLocaleDateString();
  return String(value);
}

export default function DuplicateQueue() {
  const [queue, setQueue] = useState(null);
  const [compareLead, setCompareLead] = useState(null);
  const [compareData, setCompareData] = useState(null);
  const [resolutions, setResolutions] = useState({});
  const [merging, setMerging] = useState(false);
  const [loadingCompare, setLoadingCompare] = useState(false);

  function load() {
    listDuplicateQueue().then((data) => setQueue(data.leads));
  }

  useEffect(load, []);

  async function openCompare(lead) {
    if (!lead.duplicateOfLeadId) {
      toast.error('No specific match recorded for this lead');
      return;
    }
    setCompareLead(lead);
    setLoadingCompare(true);
    try {
      const data = await compareMerge(lead._id, lead.duplicateOfLeadId._id);
      setCompareData(data);
      setResolutions({});
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not load comparison');
      setCompareLead(null);
    } finally {
      setLoadingCompare(false);
    }
  }

  function closeCompare() {
    setCompareLead(null);
    setCompareData(null);
    setResolutions({});
  }

  async function handleConfirmMerge() {
    confirmDeleteToast(
      `Merge "${compareData.loser.name}" into "${compareData.survivor.name}"? This can't be undone.`,
      async () => {
        setMerging(true);
        try {
          await mergeLeads(compareData.survivor._id, compareData.loser._id, resolutions);
          toast.success('Leads merged');
          closeCompare();
          load();
        } catch (err) {
          toast.error(err.response?.data?.error || 'Merge failed');
        } finally {
          setMerging(false);
        }
      }
    );
  }

  async function handleResolve(lead) {
    confirmDeleteToast(`Mark "${lead.name}" as a distinct person (not a duplicate)?`, async () => {
      try {
        await resolveDuplicate(lead._id);
        toast.success('Marked as distinct person');
        load();
      } catch (err) {
        toast.error(err.response?.data?.error || 'Could not resolve');
      }
    });
  }

  return (
    <div>
      <div className="section-card">
        <div className="section-header">
          <h3>Duplicate Review Queue</h3>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Lead</th>
                <th>Contact</th>
                <th>Flag</th>
                <th>Possible Match</th>
                <th>Assigned To</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {queue?.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-state">
                      <div className="icon"><Users size={40} /></div>
                      <h3>No open duplicates</h3>
                      <p>Every flagged lead has been resolved or merged.</p>
                    </div>
                  </td>
                </tr>
              )}
              {queue?.map((lead) => (
                <tr key={lead._id}>
                  <td>
                    <Link to={`/leads/${lead._id}`}><strong>{lead.name}</strong></Link>
                    <div style={{ fontSize: '0.6875rem', color: 'var(--fg-muted)' }}>{lead.leadCode}</div>
                  </td>
                  <td style={{ fontSize: '0.75rem' }}>
                    {lead.phone || '—'}
                    <br />
                    <span style={{ color: 'var(--fg-muted)' }}>{lead.email}</span>
                  </td>
                  <td>
                    <span className={`badge ${lead.duplicateFlag === 'REVIEW' ? 'badge-lost' : 'badge-contacted'}`}>
                      {lead.duplicateFlag}
                    </span>
                  </td>
                  <td>
                    {lead.duplicateOfLeadId ? (
                      <Link to={`/leads/${lead.duplicateOfLeadId._id}`} style={{ fontSize: '0.8125rem' }}>
                        {lead.duplicateOfLeadId.name} ({lead.duplicateOfLeadId.leadCode})
                      </Link>
                    ) : (
                      <span className="text-(--fg-muted)" style={{ fontSize: '0.8125rem' }}>—</span>
                    )}
                  </td>
                  <td>{lead.assignedTo?.name || 'Unassigned'}</td>
                  <td>
                    <div className="flex gap-2">
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => openCompare(lead)}>
                        <GitMerge size={13} /> Compare & Merge
                      </button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleResolve(lead)}>
                        Distinct Person
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {compareLead && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && closeCompare()}>
          <div className="modal" style={{ width: '90vw', maxWidth: 900, maxHeight: '85vh' }}>
            <div className="modal-header">
              <h2>Compare & Merge</h2>
            </div>
            {loadingCompare && <p className="text-sm text-(--fg-muted)">Loading…</p>}
            {compareData && (
              <>
                <p className="text-sm mb-3">
                  <strong>{compareData.survivor.name}</strong> ({compareData.survivor.leadCode}, older) will
                  survive. <strong>{compareData.loser.name}</strong> ({compareData.loser.leadCode}) will be
                  marked merged — never deleted, all its history moves to the survivor.
                </p>
                {compareData.conflicts.length === 0 ? (
                  <p className="text-sm text-(--fg-muted) mb-4">No conflicting fields — the survivor's values will be kept as-is.</p>
                ) : (
                  <div className="flex flex-col gap-3 mb-4" style={{ maxHeight: '50vh', overflowY: 'auto' }}>
                    {compareData.conflicts.map((field) => (
                      <div key={field} className="border-b border-(--border) pb-2">
                        <div className="text-xs text-(--fg-muted) mb-1">{FIELD_LABELS[field] || field}</div>
                        <div className="flex gap-4">
                          <label className="flex items-center gap-2 text-sm" style={{ flex: 1 }}>
                            <input
                              type="radio"
                              name={`resolve-${field}`}
                              checked={(resolutions[field] || 'survivor') === 'survivor'}
                              onChange={() => setResolutions((r) => ({ ...r, [field]: 'survivor' }))}
                            />
                            {displayValue(compareData.survivor[field])}
                          </label>
                          <label className="flex items-center gap-2 text-sm" style={{ flex: 1 }}>
                            <input
                              type="radio"
                              name={`resolve-${field}`}
                              checked={resolutions[field] === 'loser'}
                              onChange={() => setResolutions((r) => ({ ...r, [field]: 'loser' }))}
                            />
                            {displayValue(compareData.loser[field])}
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={closeCompare}>Cancel</button>
                  <button type="button" className="btn btn-primary" onClick={handleConfirmMerge} disabled={merging}>
                    {merging ? 'Merging…' : 'Confirm Merge'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
