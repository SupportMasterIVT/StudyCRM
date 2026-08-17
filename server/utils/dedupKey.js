import { normalizePhone } from './normalizePhone.js';

// Two leads are treated as the same person if EITHER their email OR their phone matches
// an existing lead — not both, per explicit product decision. Tradeoff accepted knowingly:
// two different people who happen to share a phone (e.g. a shared office/family line)
// would be treated as duplicates too. If that turns out to matter, phone-only matches
// could be downgraded to a "possible duplicate" flag instead of a hard skip.
export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

// Mongo query usable directly in Lead.findOne(...) to find an existing duplicate.
export function buildDuplicateLeadQuery(email, phone) {
  const normalizedEmail = normalizeEmail(email);
  const normalizedPhone = normalizePhone(phone);
  const or = [{ email: normalizedEmail }];
  if (normalizedPhone) or.push({ normalizedPhone });
  return { $or: or };
}

// Keep the existing public import path stable for controllers and intake services.
export { normalizePhone };
