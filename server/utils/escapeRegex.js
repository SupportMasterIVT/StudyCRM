// Shared by any search/match feature building a RegExp from user input (lead search,
// duplicate-engine name matching) — escapes regex metacharacters so they're treated as
// literal text instead of accidentally valid regex syntax.
export function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
