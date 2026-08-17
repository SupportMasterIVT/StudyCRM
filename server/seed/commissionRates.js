// Placeholder rows only. They make the configuration and effective-date structure
// visible, but cannot back a payout until the business confirms a real value.
export const commissionRates = ['Agent', 'Partner', 'Counsellor'].map((payeeType) => ({
  payeeType,
  tier: 'Standard',
  triggerEvent: '[TBD]',
  rateType: 'TBD',
  rateValue: null,
  payoutTiming: '[TBD]',
  effectiveFrom: new Date('2026-07-30T00:00:00.000Z'),
  effectiveTo: null,
  decisionStatus: 'pending',
  notes: 'Placeholder only — replace after the business confirms the trigger, rate, and payout timing.',
  active: true,
}));
