export const DOCUMENT_CATEGORY_LABELS = {
  brochure: 'Brochure',
  ppts: 'PPTs',
  trainings_and_forms: 'Trainings & Forms',
  counselling_sheet: 'Counselling Sheet',
  expenses: 'Expenses',
  others: 'Others',
};

export const DOCUMENT_CATEGORY_FILTERS = [
  { value: '', label: 'All' },
  ...Object.entries(DOCUMENT_CATEGORY_LABELS).map(([value, label]) => ({ value, label })),
];

// A fixed color per category so the student document library reads visually distinct
// at a glance, same convention as acquisitionSources.js's ACQUISITION_SOURCE_COLORS.
export const DOCUMENT_CATEGORY_COLORS = {
  brochure: '#2563EB',
  ppts: '#D97706',
  trainings_and_forms: '#7C3AED',
  counselling_sheet: '#0D9488',
  expenses: '#DB2777',
  others: '#6B7280',
};
