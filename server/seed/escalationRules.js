const rule = (triggerCode, label, alertCode, windowHours, escalateToRole, finalOwnerRole, extra = {}) => ({
  triggerCode, label, alertCode, windowHours, escalateToRole, finalOwnerRole, ...extra,
});

// Context/15_BLUEPRINT_ALERTS_ROLES.md lines 60-81 — all 8 escalation-matrix triggers.
// Only 4 have a real signal anywhere in the app to escalate from; the other 4 are seeded
// as decisionStatus: 'pending' documentation, not fake triggers (see escalationSweep.js
// and duplicateEngine.js for what actually fires).
export const escalationRules = [
  rule('ESC-01', 'Next_Action overdue 2+ days', 'ALT-04', 48, 'head_sales_center', 'head_sales_center', {
    firstOwnerRole: 'counsellor',
    decisionStatus: 'confirmed',
  }),
  rule('ESC-02', 'NEW uncontacted > 1 working day', 'ALT-03', 0, 'head_sales_center', 'head_sales_center', {
    firstOwnerRole: 'duty_counsellor',
    decisionStatus: 'confirmed',
  }),
  rule('ESC-03', 'Unassigned lead > 4 hours', 'ALT-09', 0, 'head_sales_center', 'head_sales_center', {
    firstOwnerRole: 'system',
    decisionStatus: 'confirmed',
  }),
  rule('ESC-04', 'Duplicate hard match conflict', 'ALT-01', 0, 'head_sales_center', 'head_sales_center', {
    firstOwnerRole: 'intake_user',
    decisionStatus: 'confirmed',
    decisionNote: 'Handled synchronously in duplicateEngine.js at the moment of the hard block, not swept — ALT-01 never persists an Alert row (see U13\'s own note).',
  }),
  rule('ESC-05', 'Student complaint / quality issue', null, null, 'head_sales_center', 'owner_board', {
    firstOwnerRole: 'counsellor',
    decisionStatus: 'pending',
    decisionNote: 'No complaint/quality-issue tracking model exists anywhere in the app yet.',
  }),
  rule('ESC-06', 'Visa refusal', null, null, 'head_sales_center', 'head_sales_center', {
    firstOwnerRole: 'counsellor',
    decisionStatus: 'pending',
    decisionNote: 'Lead.lostReason is freeform text; no structured "visa refused" signal to detect from.',
  }),
  rule('ESC-07', 'Commission / fee dispute', null, null, 'head_sales_center', 'owner_board', {
    firstOwnerRole: 'counsellor',
    decisionStatus: 'pending',
    decisionNote: 'No Commission/Transaction model exists yet (blocked on Chunk 23/23a).',
  }),
  rule('ESC-08', 'IEPL / partner lead ownership dispute', null, null, 'owner_board', 'owner_board', {
    firstOwnerRole: 'head_sales_center',
    decisionStatus: 'pending',
    decisionNote: 'No dispute-tracking model exists anywhere in the app.',
  }),
];
