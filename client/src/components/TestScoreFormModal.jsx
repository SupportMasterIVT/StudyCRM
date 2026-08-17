import { useState } from 'react';
import { X } from 'lucide-react';
import toast from 'react-hot-toast';
import { createTestScore, updateTestScore } from '../api/testScores';

const TEST_TYPES = ['IELTS', 'TOEFL', 'PTE', 'Duolingo', 'GRE', 'GMAT', 'SAT', 'Other'];
const STATUSES = ['Planned', 'Booked', 'Appeared', 'Valid', 'Expired', 'Retake Needed'];
// Only these test types have the 4-section breakdown — GRE/GMAT/SAT just use Overall.
const SECTIONED_TYPES = ['IELTS', 'TOEFL', 'PTE', 'Duolingo'];

function toDateInput(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : '';
}

const EMPTY_FIELDS = {
  testType: 'IELTS',
  overall: '',
  listening: '',
  reading: '',
  writing: '',
  speaking: '',
  testDate: '',
  validUntil: '',
  trfRef: '',
  status: 'Planned',
  notes: '',
};

export default function TestScoreFormModal({ lead, testScore, onClose, onSaved }) {
  const isEdit = !!testScore;
  const [fields, setFields] = useState(() =>
    isEdit
      ? {
          testType: testScore.testType,
          overall: testScore.overall ?? '',
          listening: testScore.listening ?? '',
          reading: testScore.reading ?? '',
          writing: testScore.writing ?? '',
          speaking: testScore.speaking ?? '',
          testDate: toDateInput(testScore.testDate),
          validUntil: toDateInput(testScore.validUntil),
          trfRef: testScore.trfRef || '',
          status: testScore.status,
          notes: testScore.notes || '',
        }
      : EMPTY_FIELDS
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  function setField(name, value) {
    setFields((f) => ({ ...f, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const num = (v) => (v === '' ? null : Number(v));
    const payload = {
      testType: fields.testType,
      overall: num(fields.overall),
      listening: num(fields.listening),
      reading: num(fields.reading),
      writing: num(fields.writing),
      speaking: num(fields.speaking),
      testDate: fields.testDate || null,
      validUntil: fields.validUntil || null,
      trfRef: fields.trfRef,
      status: fields.status,
      notes: fields.notes,
    };

    setSaving(true);
    setError(null);
    try {
      if (isEdit) {
        await updateTestScore(testScore._id, payload);
        toast.success('Test score updated');
      } else {
        await createTestScore({ ...payload, lead: lead._id });
        toast.success('Test score logged');
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  const showSections = SECTIONED_TYPES.includes(fields.testType);

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ width: 560 }}>
        <div className="modal-header">
          <h2>{isEdit ? 'Edit Test Score' : 'Add Test Score'}</h2>
          <button type="button" className="modal-close" onClick={onClose}><X size={16} /></button>
        </div>

        {error && (
          <p className="mb-3 rounded px-3 py-2 text-sm" style={{ background: 'var(--destructive-light)', color: 'var(--destructive)' }}>
            {error}
          </p>
        )}

        <form onSubmit={handleSubmit}>
          <div className="detail-grid">
            <div className="form-group">
              <label>Test Type</label>
              <select className="form-select" value={fields.testType} onChange={(e) => setField('testType', e.target.value)}>
                {TEST_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Status</label>
              <select className="form-select" value={fields.status} onChange={(e) => setField('status', e.target.value)}>
                {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Overall Score</label>
              <input type="number" step="0.5" className="form-input" value={fields.overall} onChange={(e) => setField('overall', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Test Date</label>
              <input type="date" className="form-input" value={fields.testDate} onChange={(e) => setField('testDate', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Valid Until</label>
              <input type="date" className="form-input" value={fields.validUntil} onChange={(e) => setField('validUntil', e.target.value)} />
            </div>
            <div className="form-group">
              <label>TRF Reference</label>
              <input className="form-input" value={fields.trfRef} onChange={(e) => setField('trfRef', e.target.value)} />
            </div>
          </div>

          {showSections && (
            <div className="detail-grid">
              <div className="form-group">
                <label>Listening</label>
                <input type="number" step="0.5" className="form-input" value={fields.listening} onChange={(e) => setField('listening', e.target.value)} />
              </div>
              <div className="form-group">
                <label>Reading</label>
                <input type="number" step="0.5" className="form-input" value={fields.reading} onChange={(e) => setField('reading', e.target.value)} />
              </div>
              <div className="form-group">
                <label>Writing</label>
                <input type="number" step="0.5" className="form-input" value={fields.writing} onChange={(e) => setField('writing', e.target.value)} />
              </div>
              <div className="form-group">
                <label>Speaking</label>
                <input type="number" step="0.5" className="form-input" value={fields.speaking} onChange={(e) => setField('speaking', e.target.value)} />
              </div>
            </div>
          )}

          <div className="form-group">
            <label>Notes</label>
            <textarea className="form-input" rows={2} value={fields.notes} onChange={(e) => setField('notes', e.target.value)} />
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Add Test Score'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
