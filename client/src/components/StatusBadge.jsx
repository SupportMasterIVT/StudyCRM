// Defined once, reused everywhere a lead status is shown (05_UI_CONTEXT.md).
// Uses the .badge / .badge-* classes from the crm-ui.html design system (index.css).
// 16-stage blueprint pipeline (Chunk 9, replaces the original 6-status one) — colors
// grouped by phase, reusing the original 5 where the phase matches closely and adding
// 4 new ones (docs/shortlist, offer/deposit, visa, pre-departure) for genuinely
// distinct phases that would otherwise collapse into one indistinguishable color.
export const LEAD_STATUS_CLASSES = {
  NEW: 'badge-new',
  CONTACTED: 'badge-contacted',
  PROFILED: 'badge-qualified',
  DOCS_COLLECT: 'badge-docs',
  SHORTLIST: 'badge-docs',
  APPLICATION: 'badge-application',
  OFFER: 'badge-offer',
  ACCEPT_DEPOSIT: 'badge-offer',
  VISA_PREP: 'badge-visa',
  VISA_FILED: 'badge-visa',
  VISA_RESULT: 'badge-visa',
  PRE_DEPARTURE: 'badge-predeparture',
  ENROLLED: 'badge-enrolled',
  ALUMNI: 'badge-enrolled',
  LOST: 'badge-lost',
  MERGED: 'badge-churned',
};

export const LEAD_STATUS_LABELS = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  PROFILED: 'Profiled',
  DOCS_COLLECT: 'Docs Collection',
  SHORTLIST: 'Shortlist',
  APPLICATION: 'Application',
  OFFER: 'Offer',
  ACCEPT_DEPOSIT: 'Accepted + Deposit',
  VISA_PREP: 'Visa Prep',
  VISA_FILED: 'Visa Filed',
  VISA_RESULT: 'Visa Decision',
  PRE_DEPARTURE: 'Pre-Departure',
  ENROLLED: 'Enrolled',
  ALUMNI: 'Alumni',
  LOST: 'Lost',
  MERGED: 'Merged',
};

// Solid hex equivalents of the badge colors above, for the Dashboard/CounselorDetailPanel
// pipeline bars and legend dots (those need a real color value, not a CSS class) — one
// definition instead of two copies that would otherwise drift out of sync.
export const LEAD_STATUS_COLORS = {
  NEW: '#3B82F6',
  CONTACTED: '#F59E0B',
  PROFILED: '#8B5CF6',
  DOCS_COLLECT: '#14B8A6',
  SHORTLIST: '#0D9488',
  APPLICATION: '#6366F1',
  OFFER: '#F97316',
  ACCEPT_DEPOSIT: '#EA580C',
  VISA_PREP: '#06B6D4',
  VISA_FILED: '#0891B2',
  VISA_RESULT: '#0E7490',
  PRE_DEPARTURE: '#F43F5E',
  ENROLLED: '#10B981',
  ALUMNI: '#059669',
  LOST: '#6B7280',
  MERGED: '#94A3B8',
};

export default function StatusBadge({ status }) {
  const cls = LEAD_STATUS_CLASSES[status] || 'badge-lost';
  const label = LEAD_STATUS_LABELS[status] || status;
  return <span className={`badge ${cls}`}>{label}</span>;
}
