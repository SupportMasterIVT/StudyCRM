// Same "define once, reuse everywhere" pattern as StatusBadge, for application status.
// 11-value workflow per 16_BLUEPRINT_MODULES.md (Chunk 22) — reuses the existing badge
// color classes, grouping related statuses onto the same band (both offer variants
// share a color; both terminal statuses share the existing "lost" red).
export const APPLICATION_STATUS_CLASSES = {
  not_started: 'badge-new',
  draft: 'badge-new',
  submitted: 'badge-contacted',
  under_review: 'badge-contacted',
  offer_conditional: 'badge-qualified',
  offer_unconditional: 'badge-qualified',
  accepted: 'badge-enrolled',
  deposit_paid: 'badge-enrolled',
  cas_i20_coe_issued: 'badge-enrolled',
  rejected: 'badge-lost',
  withdrawn: 'badge-lost',
};

export const APPLICATION_STATUS_LABELS = {
  not_started: 'Not Started',
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'Under Review',
  offer_conditional: 'Offer Conditional',
  offer_unconditional: 'Offer Unconditional',
  accepted: 'Accepted',
  deposit_paid: 'Deposit Paid',
  cas_i20_coe_issued: 'CAS / I-20 / CoE Issued',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

export default function ApplicationStatusBadge({ status }) {
  const cls = APPLICATION_STATUS_CLASSES[status] || 'badge-lost';
  const label = APPLICATION_STATUS_LABELS[status] || status;
  return <span className={`badge ${cls}`}>{label}</span>;
}
