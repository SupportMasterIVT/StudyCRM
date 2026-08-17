// Chunk 20 — Q10 resolved 2026-07-31: Monday-Saturday working week (this business's
// typical 6-day schedule), no public-holiday calendar for v1. Sunday (day 0) is the
// only non-working day recognized — refine later if false alerts show a holiday
// calendar is actually needed.
export function isWorkingDay(date) {
  return date.getDay() !== 0;
}

// The Date that is `n` working days after `from` — e.g. "1 working day after this lead
// was created" for ALT-03's deadline.
export function addWorkingDays(from, n) {
  const result = new Date(from);
  let remaining = n;
  while (remaining > 0) {
    result.setDate(result.getDate() + 1);
    if (isWorkingDay(result)) remaining -= 1;
  }
  return result;
}

// Has at least `n` working days elapsed between `from` and `now`?
export function hasElapsedWorkingDays(from, n, now = new Date()) {
  return now >= addWorkingDays(from, n);
}
