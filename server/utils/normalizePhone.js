/**
 * Normalize a phone value for duplicate matching.
 *
 * Indian mobile numbers are stored as their 10-digit national number. We only strip a
 * country/trunk prefix when the remaining value is exactly 10 digits; ambiguous foreign
 * or malformed values are left as digits-only strings instead of being guessed at.
 */
export function normalizePhone(phone) {
  const digits = String(phone ?? '').replace(/\D/g, '');

  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  if (digits.length === 13 && digits.startsWith('091')) return digits.slice(3);

  return digits;
}
