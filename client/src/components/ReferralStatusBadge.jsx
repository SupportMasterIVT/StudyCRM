// Same "define once, reuse everywhere" pattern as TransactionStatusBadge, for
// Referral.recognitionStatus (Chunk 25).
export const REFERRAL_STATUS_CLASSES = {
  Pending: 'badge-new',
  Completed: 'badge-enrolled',
};

export default function ReferralStatusBadge({ status }) {
  const cls = REFERRAL_STATUS_CLASSES[status] || 'badge-lost';
  return <span className={`badge ${cls}`}>{status}</span>;
}
