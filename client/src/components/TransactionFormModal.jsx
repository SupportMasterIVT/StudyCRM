import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import toast from 'react-hot-toast';
import { createTransaction, listCommissionRates, listPayoutPayees, updateTransaction } from '../api/transactions';
import { listLeads } from '../api/leads';
import { TRANSACTION_STATUS_LABELS } from './TransactionStatusBadge';
import { PayoutTransactionTypes, TransactionTypeLabels } from '../constants/transactionTypes';

function toDateInput(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : '';
}

const EMPTY_FIELDS = {
  txnType: 'Advisory_Fee',
  amountINR: '',
  status: 'Pending',
  description: '',
  dueDate: '',
  paidDate: '',
  paymentMode: '',
  invoiceRef: '',
  country: '',
  university: '',
  expectedCommissionINR: '',
  commissionStatus: '',
  commissionReceivedDate: '',
  notes: '',
  payeeType: '',
  payee: '',
  commissionRate: '',
};

// Shared create/edit form between Finance.jsx (org-wide, needs a lead picker) and
// LeadDetail.jsx's Financial section (lead already fixed) — one field set, can't drift
// between the two entry points. Pass `lead` to lock it (LeadDetail); pass `transaction`
// to edit an existing one instead of creating.
export default function TransactionFormModal({ lead, transaction, onClose, onSaved }) {
  const isEdit = !!transaction;
  const [selectedLead, setSelectedLead] = useState(lead || transaction?.lead || null);
  const [leadQuery, setLeadQuery] = useState('');
  const [leadResults, setLeadResults] = useState([]);
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [payees, setPayees] = useState([]);
  const [rates, setRates] = useState([]);

  useEffect(() => {
    if (!transaction) return;
    setFields({
      txnType: transaction.txnType || 'Advisory_Fee',
      amountINR: transaction.amountINR ?? '',
      status: transaction.status || 'Pending',
      description: transaction.description || '',
      dueDate: toDateInput(transaction.dueDate),
      paidDate: toDateInput(transaction.paidDate),
      paymentMode: transaction.paymentMode || '',
      invoiceRef: transaction.invoiceRef || '',
      country: transaction.country || '',
      university: transaction.university || '',
      expectedCommissionINR: transaction.expectedCommissionINR ?? '',
      commissionStatus: transaction.commissionStatus || '',
      commissionReceivedDate: toDateInput(transaction.commissionReceivedDate),
      notes: transaction.notes || '',
      payeeType: transaction.payeeType || '',
      payee: transaction.payee?._id || transaction.payee || '',
      commissionRate: transaction.commissionRate?._id || transaction.commissionRate || '',
    });
  }, [transaction]);

  const isPayout = PayoutTransactionTypes.includes(fields.txnType);
  useEffect(() => {
    if (!isPayout) return;
    Promise.all([listPayoutPayees(), listCommissionRates()]).then(([p, r]) => {
      setPayees(p.payees);
      setRates(r.rates);
    });
  }, [isPayout]);

  useEffect(() => {
    if (lead || isEdit || !leadQuery.trim()) {
      setLeadResults([]);
      return;
    }
    const timeout = setTimeout(() => {
      listLeads({ search: leadQuery.trim(), limit: 8 }).then((data) => setLeadResults(data.leads));
    }, 250);
    return () => clearTimeout(timeout);
  }, [leadQuery, lead, isEdit]);

  function setField(name, value) {
    setFields((f) => ({ ...f, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!isEdit && !selectedLead) {
      setError('Choose a lead first');
      return;
    }
    if (!fields.amountINR) {
      setError('Amount is required');
      return;
    }

    const payload = {
      txnType: fields.txnType,
      amountINR: Number(fields.amountINR),
      status: fields.status,
      description: fields.description,
      dueDate: fields.dueDate || null,
      paidDate: fields.paidDate || null,
      paymentMode: fields.paymentMode,
      invoiceRef: fields.invoiceRef,
      country: fields.country,
      university: fields.university,
      expectedCommissionINR: fields.expectedCommissionINR === '' ? null : Number(fields.expectedCommissionINR),
      commissionStatus: fields.commissionStatus || null,
      commissionReceivedDate: fields.commissionReceivedDate || null,
      notes: fields.notes,
      ...(isPayout ? { payeeType: fields.payeeType, payee: fields.payee, commissionRate: fields.commissionRate } : {}),
    };

    setSaving(true);
    setError(null);
    try {
      if (isEdit) {
        await updateTransaction(transaction._id, payload);
        toast.success('Transaction updated');
      } else {
        await createTransaction({ ...payload, lead: selectedLead._id });
        toast.success('Transaction logged');
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ width: 640 }}>
        <div className="modal-header">
          <h2>{isEdit ? 'Edit Transaction' : 'Log Transaction'}</h2>
          <button type="button" className="modal-close" onClick={onClose}><X size={16} /></button>
        </div>

        {error && (
          <p className="mb-3 rounded px-3 py-2 text-sm" style={{ background: 'var(--destructive-light)', color: 'var(--destructive)' }}>
            {error}
          </p>
        )}

        <form onSubmit={handleSubmit}>
          {!lead && !isEdit && (
            <div className="form-group">
              <label>Lead</label>
              {selectedLead ? (
                <div className="flex items-center justify-between gap-2 rounded border px-3 py-2" style={{ borderColor: 'var(--border)' }}>
                  <span className="text-sm"><strong>{selectedLead.name}</strong> {selectedLead.leadCode ? `· ${selectedLead.leadCode}` : ''}</span>
                  <button type="button" className="text-xs text-(--fg-muted)" onClick={() => setSelectedLead(null)}>Change</button>
                </div>
              ) : (
                <>
                  <input
                    className="form-input"
                    placeholder="Search leads by name, email, or phone…"
                    value={leadQuery}
                    onChange={(e) => setLeadQuery(e.target.value)}
                  />
                  {leadResults.length > 0 && (
                    <div className="mt-1 rounded border" style={{ borderColor: 'var(--border)', maxHeight: 180, overflowY: 'auto' }}>
                      {leadResults.map((l) => (
                        <button
                          type="button"
                          key={l._id}
                          className="block w-full text-left px-3 py-2 text-sm"
                          onClick={() => { setSelectedLead(l); setLeadQuery(''); setLeadResults([]); }}
                        >
                          <strong>{l.name}</strong> {l.leadCode ? `· ${l.leadCode}` : ''}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          {(lead || isEdit) && selectedLead && (
            <div className="form-group">
              <label>Lead</label>
              <div className="text-sm">{selectedLead.name} {selectedLead.leadCode ? `· ${selectedLead.leadCode}` : ''}</div>
            </div>
          )}

          <div className="detail-grid">
            <div className="form-group">
              <label>Transaction Type</label>
              <select className="form-select" value={fields.txnType} onChange={(e) => setField('txnType', e.target.value)}>
                {Object.entries(TransactionTypeLabels).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Amount (INR)</label>
              <input type="number" className="form-input" value={fields.amountINR} onChange={(e) => setField('amountINR', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Status</label>
              <select className="form-select" value={fields.status} onChange={(e) => setField('status', e.target.value)}>
                {Object.entries(TRANSACTION_STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Due Date</label>
              <input type="date" className="form-input" value={fields.dueDate} onChange={(e) => setField('dueDate', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Paid Date</label>
              <input type="date" className="form-input" value={fields.paidDate} onChange={(e) => setField('paidDate', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Payment Mode</label>
              <input className="form-input" value={fields.paymentMode} onChange={(e) => setField('paymentMode', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Invoice Reference</label>
              <input className="form-input" value={fields.invoiceRef} onChange={(e) => setField('invoiceRef', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Country</label>
              <input className="form-input" value={fields.country} onChange={(e) => setField('country', e.target.value)} />
            </div>
            <div className="form-group">
              <label>University</label>
              <input className="form-input" value={fields.university} onChange={(e) => setField('university', e.target.value)} />
            </div>
          </div>

          <div className="form-group">
            <label>Description</label>
            <input className="form-input" value={fields.description} onChange={(e) => setField('description', e.target.value)} />
          </div>

          {isPayout && (
            <div className="detail-grid">
              <div className="form-group">
                <label>Payee Type</label>
                <select className="form-select" value={fields.payeeType} onChange={(e) => setField('payeeType', e.target.value)} required>
                  <option value="">Choose type</option>
                  {['Agent', 'Partner', 'Counsellor'].map((value) => <option key={value}>{value}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Payee</label>
                <select className="form-select" value={fields.payee} onChange={(e) => setField('payee', e.target.value)} required>
                  <option value="">Choose payee</option>
                  {payees.filter((p) => fields.payeeType === 'Agent' ? p.role === 'agent' : fields.payeeType === 'Partner' ? p.role === 'partner' : ['counsellor', 'counsellor_btl'].includes(p.role)).map((p) => <option key={p._id} value={p._id}>{p.name}{p.orgName ? ` — ${p.orgName}` : ''}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Commission Rate</label>
                <select className="form-select" value={fields.commissionRate} onChange={(e) => setField('commissionRate', e.target.value)} required>
                  <option value="">Choose effective rate</option>
                  {rates.filter((r) => r.payeeType === fields.payeeType).map((r) => <option key={r._id} value={r._id}>{r.tier} · {r.decisionStatus === 'confirmed' ? `${r.rateValue} ${r.rateType}` : '[TBD — unavailable]'}</option>)}
                </select>
              </div>
            </div>
          )}

          <div className="section-header" style={{ padding: '8px 0', marginTop: 8 }}>
            <h4 className="text-sm text-(--fg-muted)">Commission tracking (optional)</h4>
          </div>
          <div className="detail-grid">
            <div className="form-group">
              <label>Expected Commission (INR)</label>
              <input type="number" className="form-input" value={fields.expectedCommissionINR} onChange={(e) => setField('expectedCommissionINR', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Commission Status</label>
              <select className="form-select" value={fields.commissionStatus} onChange={(e) => setField('commissionStatus', e.target.value)}>
                <option value="">—</option>
                {Object.entries(TRANSACTION_STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Commission Received Date</label>
              <input type="date" className="form-input" value={fields.commissionReceivedDate} onChange={(e) => setField('commissionReceivedDate', e.target.value)} />
            </div>
          </div>

          <div className="form-group">
            <label>Notes</label>
            <textarea className="form-input" rows={2} value={fields.notes} onChange={(e) => setField('notes', e.target.value)} />
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Log Transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
