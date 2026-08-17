const KEY_LABELS = {
  status: 'status',
  lostReason: 'lost reason',
  assignedTo: 'assigned to',
  nextFollowUpDate: 'next follow-up',
  source: 'source',
  type: 'type',
  lead: 'lead',
};

// Renders ActivityLog.meta as "status: enrolled, assigned to: Ananya Gupta" instead of
// raw JSON — meta values are already human-readable strings by the time they're stored
// (see leadController.js), this just formats the key/value pairs for display.
export function formatActivityMeta(meta) {
  if (!meta) return '';
  return Object.entries(meta)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => `${KEY_LABELS[key] || key}: ${value}`)
    .join(', ');
}
