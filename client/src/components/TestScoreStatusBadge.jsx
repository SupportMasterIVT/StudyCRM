// Same "define once, reuse everywhere" pattern as TransactionStatusBadge/
// ReferralStatusBadge, for TestScore.status (Chunk 27, 6-value enum).
export const TEST_SCORE_STATUS_CLASSES = {
  Planned: 'badge-new',
  Booked: 'badge-new',
  Appeared: 'badge-contacted',
  Valid: 'badge-enrolled',
  Expired: 'badge-lost',
  'Retake Needed': 'badge-lost',
};

export default function TestScoreStatusBadge({ status }) {
  const cls = TEST_SCORE_STATUS_CLASSES[status] || 'badge-lost';
  return <span className={`badge ${cls}`}>{status}</span>;
}
