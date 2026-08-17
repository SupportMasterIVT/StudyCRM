// Chunk 36b — Lead.budgetRange is free text entered by counsellors (e.g. "50 lakh",
// "10-20 Lakhs", "40", "50lakhs" — real samples pulled from the live database before
// writing this). The tracker's matcher needs a single INR number as an eligibility
// ceiling. Rule: extract every numeric group, treat as lakhs (the dominant real-world
// unit) unless "crore"/"cr" is explicitly present, and take the LARGEST value found —
// the upper bound of a range, since this feeds an eligibility ceiling and the lower
// bound would under-match real affordability. A bare number with no unit is treated as
// lakhs too, matching every other real sample. Returns null for anything with no
// parseable number at all, rather than guessing — same "don't fabricate" principle as
// normalizeDegreeLabel in leadIntakeService.js.
const LAKH = 100000;
const CRORE = 10000000;

export function parseBudgetRange(raw) {
  const text = String(raw || '').toLowerCase();
  const numbers = text.match(/\d+(\.\d+)?/g);
  if (!numbers || numbers.length === 0) return null;

  const unit = /\bcr(ore)?\b/.test(text) ? CRORE : LAKH;
  const upperBound = Math.max(...numbers.map(Number));
  return Math.round(upperBound * unit);
}
