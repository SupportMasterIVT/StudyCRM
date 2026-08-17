// Same "define once, reuse everywhere" pattern as ApplicationStatusBadge, for
// Transaction.status (Chunk 23) — 7-value enum per 11_BLUEPRINT_DATA_MODEL.md.
export const TRANSACTION_STATUS_CLASSES = {
  Pending: 'badge-new',
  Approved: 'badge-qualified',
  Expected: 'badge-new',
  Partial: 'badge-contacted',
  Received: 'badge-enrolled',
  Paid: 'badge-enrolled',
  Waived: 'badge-qualified',
  Cancelled: 'badge-lost',
};

export const TRANSACTION_STATUS_LABELS = {
  Pending: 'Pending',
  Approved: 'Approved',
  Partial: 'Partial',
  Paid: 'Paid',
  Waived: 'Waived',
  Expected: 'Expected',
  Received: 'Received',
  Cancelled: 'Cancelled',
};

export default function TransactionStatusBadge({ status }) {
  const cls = TRANSACTION_STATUS_CLASSES[status] || 'badge-lost';
  const label = TRANSACTION_STATUS_LABELS[status] || status;
  return <span className={`badge ${cls}`}>{label}</span>;
}
