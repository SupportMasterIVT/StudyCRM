// Shared between LeadNew.jsx (create) and LeadDetail.jsx (edit) so the two forms
// can't drift into offering different option sets for the same underlying field.
export const COUNTRY_SUGGESTIONS = ['United Kingdom', 'Germany', 'United States', 'Canada', 'Australia', 'Georgia', 'New Zealand', 'Russia', 'Ireland', 'Curacao', 'Armenia', 'Austria', 'Italy', 'Poland'];
export const COURSE_LEVELS = ['', 'UG', 'PG', 'Diploma', 'PhD', 'Foundation', 'Other'];
// The business only runs two intake cycles a year — a bounded dropdown instead of free
// text avoids "Fall 2026" / "September 2026" / "Sept 26" all meaning the same thing.
export const TARGET_INTAKES = ['', 'September 2026', 'January 2027', 'September 2027', 'January 2028'];
export const QUALIFICATIONS = ['', '10th / High School', '12th / Higher Secondary', 'Diploma', "Bachelor's Degree", "Master's Degree", 'Doctorate (PhD)', 'Other'];
// 10th/12th are general schooling, not a "field" — every qualification past that asks
// what it's in.
export const SPECIALIZATION_LABELS = {
  Diploma: 'Diploma in what?',
  "Bachelor's Degree": "Bachelor's in what?",
  "Master's Degree": "Master's in what?",
  'Doctorate (PhD)': 'PhD in what?',
  Other: 'Please specify',
};
