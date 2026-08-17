import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { listTransactions, getCashflowSummary, getPayoutSummary } from '../api/transactions';
import { exportRevenue } from '../api/exports';
import TransactionStatusBadge, { TRANSACTION_STATUS_LABELS } from '../components/TransactionStatusBadge';
import TransactionFormModal from '../components/TransactionFormModal';
import ExportButton from '../components/ExportButton';
import { TransactionTypeLabels } from '../constants/transactionTypes';

function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

// Chunk 23 — canSeeAll-gated org-wide Finance view, mirrors Alerts.jsx's structure
// (data-table, filter bar) plus a cash-flow summary strip surfacing the blueprint's own
// "timing gap" framing (advisory fees collected early vs. commission realised late).
export default function Finance() {
  const [transactions, setTransactions] = useState(null);
  const [summary, setSummary] = useState(null);
  const [payoutSummary, setPayoutSummary] = useState([]);
  const [status, setStatus] = useState('');
  const [txnType, setTxnType] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);

  function load() {
    listTransactions({ ...(status ? { status } : {}), ...(txnType ? { txnType } : {}) }).then((data) =>
      setTransactions(data.transactions)
    );
    getCashflowSummary().then(setSummary);
    getPayoutSummary().then((data) => setPayoutSummary(data.payees));
  }

  useEffect(load, [status, txnType]);

  function handleSaved() {
    load();
  }

  return (
    <div>
      {summary && (
        <div className="stats-grid mb-4">
          <div className="stat-card">
            <div className="stat-label">Total Expected</div>
            <div className="stat-value">{formatINR(summary.totalExpected)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Total Received</div>
            <div className="stat-value">{formatINR(summary.totalReceived)}</div>
          </div>
        </div>
      )}

      {payoutSummary.length > 0 && (
        <div className="section-card mb-4">
          <div className="section-header"><h3>Commission & Incentive Payouts</h3></div>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead><tr><th>Payee</th><th>Type</th><th>Payable</th><th>Approved</th><th>Paid</th></tr></thead>
              <tbody>{payoutSummary.map((row) => (
                <tr key={row.payee._id}>
                  <td><strong>{row.payee.name}</strong>{row.payee.orgName && <div className="text-xs text-(--fg-muted)">{row.payee.orgName}</div>}</td>
                  <td>{row.payeeType}</td>
                  <td>{formatINR(row.payable)}</td>
                  <td>{formatINR(row.approved)}</td>
                  <td>{formatINR(row.paid)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      )}

      <div className="section-card">
        <div className="section-header">
          <h3>Finance</h3>
          <div className="flex items-center gap-2">
            <ExportButton label="Export Revenue" onExport={(format) => exportRevenue({ format, ...(status ? { status } : {}) })} />
            <button type="button" className="btn btn-primary btn-sm" onClick={() => { setEditing(null); setShowModal(true); }}>
              <Plus size={14} /> Log Transaction
            </button>
          </div>
        </div>

        <div className="filter-bar">
          <button type="button" className={`filter-btn ${status === '' ? 'active' : ''}`} onClick={() => setStatus('')}>All Statuses</button>
          {Object.entries(TRANSACTION_STATUS_LABELS).map(([value, label]) => (
            <button key={value} type="button" className={`filter-btn ${status === value ? 'active' : ''}`} onClick={() => setStatus(value)}>
              {label}
            </button>
          ))}
        </div>
        <div className="filter-bar">
          <button type="button" className={`filter-btn ${txnType === '' ? 'active' : ''}`} onClick={() => setTxnType('')}>All Types</button>
          {Object.entries(TransactionTypeLabels).map(([value, label]) => (
            <button key={value} type="button" className={`filter-btn ${txnType === value ? 'active' : ''}`} onClick={() => setTxnType(value)}>
              {label}
            </button>
          ))}
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Lead</th>
                <th>Type</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Due</th>
                <th>Paid</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {transactions === null && (
                <tr><td colSpan={7}><div className="empty-state"><p>Loading…</p></div></td></tr>
              )}
              {transactions?.length === 0 && (
                <tr><td colSpan={7}><div className="empty-state"><p>No transactions logged yet.</p></div></td></tr>
              )}
              {transactions?.map((t) => (
                <tr key={t._id} style={{ cursor: 'pointer' }} onClick={() => { setEditing(t); setShowModal(true); }}>
                  <td>
                    {t.lead ? (
                      <>
                        <strong>{t.lead.name}</strong>
                        <div className="text-xs text-(--fg-muted)">{t.lead.leadCode}</div>
                      </>
                    ) : <span className="text-(--fg-muted)">—</span>}
                  </td>
                  <td className="text-sm">{TransactionTypeLabels[t.txnType] || t.txnType}</td>
                  <td className="text-sm">{formatINR(t.amountINR)}</td>
                  <td><TransactionStatusBadge status={t.status} /></td>
                  <td className="text-xs text-(--fg-muted)">{t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '—'}</td>
                  <td className="text-xs text-(--fg-muted)">{t.paidDate ? new Date(t.paidDate).toLocaleDateString() : '—'}</td>
                  <td></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <TransactionFormModal
          transaction={editing}
          onClose={() => setShowModal(false)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}
