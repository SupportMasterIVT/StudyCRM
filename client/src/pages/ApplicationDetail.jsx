import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { getApplication, updateApplication } from '../api/applications';
import ApplicationStatusBadge, { APPLICATION_STATUS_LABELS } from '../components/ApplicationStatusBadge';

const CHECKLIST_STATUSES = ['pending', 'received', 'submitted'];

export default function ApplicationDetail() {
  const { id } = useParams();
  const [application, setApplication] = useState(null);
  const [fields, setFields] = useState({
    destinationCountry: '',
    targetUniversity: '',
    targetCourse: '',
    intake: '',
    applicationRef: '',
    offerType: '',
    offerDate: '',
    offerDeadline: '',
    depositAmount: '',
    depositDate: '',
    casI20CoeRef: '',
    casI20CoeDate: '',
  });
  const [newItemName, setNewItemName] = useState('');

  function toDateInput(value) {
    return value ? new Date(value).toISOString().slice(0, 10) : '';
  }

  useEffect(() => {
    getApplication(id).then((data) => {
      setApplication(data.application);
      setFields({
        destinationCountry: data.application.destinationCountry || '',
        targetUniversity: data.application.targetUniversity || '',
        targetCourse: data.application.targetCourse || '',
        intake: data.application.intake || '',
        applicationRef: data.application.applicationRef || '',
        offerType: data.application.offerType || '',
        offerDate: toDateInput(data.application.offerDate),
        offerDeadline: toDateInput(data.application.offerDeadline),
        depositAmount: data.application.depositAmount ?? '',
        depositDate: toDateInput(data.application.depositDate),
        casI20CoeRef: data.application.casI20CoeRef || '',
        casI20CoeDate: toDateInput(data.application.casI20CoeDate),
      });
    });
  }, [id]);

  async function saveFields() {
    const data = await updateApplication(id, {
      destinationCountry: fields.destinationCountry,
      targetUniversity: fields.targetUniversity,
      targetCourse: fields.targetCourse,
      intake: fields.intake,
      applicationRef: fields.applicationRef,
      offerType: fields.offerType || null,
      offerDate: fields.offerDate || null,
      offerDeadline: fields.offerDeadline || null,
      depositAmount: fields.depositAmount === '' ? null : Number(fields.depositAmount),
      depositDate: fields.depositDate || null,
      casI20CoeRef: fields.casI20CoeRef,
      casI20CoeDate: fields.casI20CoeDate || null,
    });
    setApplication(data.application);
  }

  async function handleStatusChange(e) {
    const data = await updateApplication(id, { status: e.target.value });
    setApplication(data.application);
  }

  async function handleDepositPaidChange(e) {
    const data = await updateApplication(id, { depositPaid: e.target.checked });
    setApplication(data.application);
  }

  async function handleChosenChange(e) {
    const data = await updateApplication(id, { isChosen: e.target.checked });
    setApplication(data.application);
  }

  async function updateChecklist(nextChecklist) {
    const data = await updateApplication(id, { documentChecklist: nextChecklist });
    setApplication(data.application);
  }

  function handleChecklistStatusChange(index, status) {
    const next = application.documentChecklist.map((item, i) => (i === index ? { ...item, status } : item));
    updateChecklist(next);
  }

  function handleAddChecklistItem(e) {
    e.preventDefault();
    if (!newItemName.trim()) return;
    const next = [...application.documentChecklist, { name: newItemName.trim(), status: 'pending' }];
    updateChecklist(next);
    setNewItemName('');
  }

  function handleRemoveChecklistItem(index) {
    const next = application.documentChecklist.filter((_, i) => i !== index);
    updateChecklist(next);
  }

  if (!application) return <p className="text-sm text-(--fg-muted)">Loading…</p>;

  return (
    <div style={{ maxWidth: 720 }}>
      <Link to="/applications" className="mb-4 inline-flex items-center gap-1.5 text-sm text-(--fg-secondary)">
        <ArrowLeft size={14} /> Back to Applications
      </Link>

      <div className="section-card">
        <div className="section-header">
          <div>
            <h3>{application.lead?.name}</h3>
            <p className="text-xs text-(--fg-muted)">{application.lead?.email}</p>
          </div>
          <ApplicationStatusBadge status={application.status} />
        </div>
        <div style={{ padding: 20 }}>
          <div className="flex items-center gap-4 mb-4">
            <div className="form-group" style={{ maxWidth: 260, marginBottom: 0 }}>
              <label>Status</label>
              <select className="form-select" value={application.status} onChange={handleStatusChange}>
                {Object.entries(APPLICATION_STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm" style={{ marginTop: 18 }}>
              <input type="checkbox" checked={!!application.isChosen} onChange={handleChosenChange} />
              Chosen application
            </label>
          </div>

          <div className="detail-grid">
            <div className="form-group">
              <label>Destination Country</label>
              <input
                className="form-input"
                value={fields.destinationCountry}
                onChange={(e) => setFields((f) => ({ ...f, destinationCountry: e.target.value }))}
                onBlur={saveFields}
              />
            </div>
            <div className="form-group">
              <label>Intake</label>
              <input
                className="form-input"
                placeholder="e.g. Fall 2026"
                value={fields.intake}
                onChange={(e) => setFields((f) => ({ ...f, intake: e.target.value }))}
                onBlur={saveFields}
              />
            </div>
            <div className="form-group">
              <label>Target University</label>
              <input
                className="form-input"
                value={fields.targetUniversity}
                onChange={(e) => setFields((f) => ({ ...f, targetUniversity: e.target.value }))}
                onBlur={saveFields}
              />
            </div>
            <div className="form-group">
              <label>Target Course</label>
              <input
                className="form-input"
                value={fields.targetCourse}
                onChange={(e) => setFields((f) => ({ ...f, targetCourse: e.target.value }))}
                onBlur={saveFields}
              />
            </div>
            <div className="form-group">
              <label>Application Reference</label>
              <input
                className="form-input"
                placeholder="University's own reference number"
                value={fields.applicationRef}
                onChange={(e) => setFields((f) => ({ ...f, applicationRef: e.target.value }))}
                onBlur={saveFields}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="section-card">
        <div className="section-header"><h3>Offer &amp; Deposit</h3></div>
        <div style={{ padding: 20 }}>
          <div className="detail-grid">
            <div className="form-group">
              <label>Offer Type</label>
              <select
                className="form-select"
                value={fields.offerType}
                onChange={(e) => setFields((f) => ({ ...f, offerType: e.target.value }))}
                onBlur={saveFields}
              >
                <option value="">—</option>
                <option value="Conditional">Conditional</option>
                <option value="Unconditional">Unconditional</option>
              </select>
            </div>
            <div className="form-group">
              <label>Offer Date</label>
              <input
                type="date"
                className="form-input"
                value={fields.offerDate}
                onChange={(e) => setFields((f) => ({ ...f, offerDate: e.target.value }))}
                onBlur={saveFields}
              />
            </div>
            <div className="form-group">
              <label>Offer Deadline</label>
              <input
                type="date"
                className="form-input"
                value={fields.offerDeadline}
                onChange={(e) => setFields((f) => ({ ...f, offerDeadline: e.target.value }))}
                onBlur={saveFields}
              />
            </div>
            <div className="form-group">
              <label>Deposit Amount</label>
              <input
                type="number"
                className="form-input"
                value={fields.depositAmount}
                onChange={(e) => setFields((f) => ({ ...f, depositAmount: e.target.value }))}
                onBlur={saveFields}
              />
            </div>
            <div className="form-group">
              <label>Deposit Date</label>
              <input
                type="date"
                className="form-input"
                value={fields.depositDate}
                onChange={(e) => setFields((f) => ({ ...f, depositDate: e.target.value }))}
                onBlur={saveFields}
              />
            </div>
            <div className="form-group">
              <label>Deposit Paid</label>
              <label className="flex items-center gap-2 text-sm" style={{ marginTop: 8 }}>
                <input type="checkbox" checked={!!application.depositPaid} onChange={handleDepositPaidChange} />
                Deposit received
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="section-card">
        <div className="section-header"><h3>CAS / I-20 / CoE</h3></div>
        <div style={{ padding: 20 }}>
          <div className="detail-grid">
            <div className="form-group">
              <label>Reference</label>
              <input
                className="form-input"
                placeholder="Country-specific pre-visa document reference"
                value={fields.casI20CoeRef}
                onChange={(e) => setFields((f) => ({ ...f, casI20CoeRef: e.target.value }))}
                onBlur={saveFields}
              />
            </div>
            <div className="form-group">
              <label>Date</label>
              <input
                type="date"
                className="form-input"
                value={fields.casI20CoeDate}
                onChange={(e) => setFields((f) => ({ ...f, casI20CoeDate: e.target.value }))}
                onBlur={saveFields}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="section-card">
        <div className="section-header"><h3>Document Checklist</h3></div>
        <div style={{ padding: 20 }}>
          {application.documentChecklist.length === 0 && (
            <p className="mb-3 text-sm text-(--fg-muted)">No checklist items yet.</p>
          )}
          <div className="flex flex-col gap-2 mb-4">
            {application.documentChecklist.map((item, index) => (
              <div key={`${item.name}-${index}`} className="flex items-center justify-between gap-3">
                <span className="text-sm">{item.name}</span>
                <div className="flex items-center gap-2">
                  <select
                    className="form-select"
                    style={{ padding: '4px 8px', fontSize: '0.75rem', width: 'auto' }}
                    value={item.status}
                    onChange={(e) => handleChecklistStatusChange(index, e.target.value)}
                  >
                    {CHECKLIST_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleRemoveChecklistItem(index)}
                    className="text-xs text-(--fg-muted)"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={handleAddChecklistItem} className="flex gap-2">
            <input
              className="form-input"
              placeholder="e.g. Passport copy"
              value={newItemName}
              onChange={(e) => setNewItemName(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm">Add</button>
          </form>
        </div>
      </div>
    </div>
  );
}
