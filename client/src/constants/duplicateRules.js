// Human-readable reasons for each duplicate-engine rule code (12_BLUEPRINT_INTAKE_DUPLICATES.md).
export const DUPLICATE_RULE_LABELS = {
  'DUP-01': 'Same mobile number',
  'DUP-02': 'Same email address',
  'DUP-03': 'Same name and city',
  'DUP-04': 'Same name and date of birth',
  'DUP-05': "Parent's mobile matches",
  'DUP-06': 'Alternate contact matches',
  'DUP-07': 'Similar name, same last 4 mobile digits',
};

export function describeDuplicateRules(rules) {
  return rules.map((r) => DUPLICATE_RULE_LABELS[r] || r).join(', ');
}
