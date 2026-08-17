import { doubleMetaphone } from 'double-metaphone';
import Lead from '../models/Lead.js';
import DuplicateMatchLog from '../models/DuplicateMatchLog.js';
import { normalizePhone } from '../utils/normalizePhone.js';
import { escapeRegex } from '../utils/escapeRegex.js';
import { notifyRole } from './notificationService.js';

// 12_BLUEPRINT_INTAKE_DUPLICATES.md "the seven rules".
export const DuplicateRules = {
  MOBILE: 'DUP-01',
  EMAIL: 'DUP-02',
  NAME_CITY: 'DUP-03',
  NAME_DOB: 'DUP-04',
  PARENT_MOBILE: 'DUP-05',
  ALT_CONTACT: 'DUP-06',
  PHONETIC: 'DUP-07',
};

const HARD_RULES = new Set([DuplicateRules.MOBILE, DuplicateRules.EMAIL]);
const REVIEW_RULES = new Set([DuplicateRules.PHONETIC]);

// A DuplicateMatchLog row is written on every check regardless (audit trail), but the
// head_sales_center escalation email underneath it is throttled per matched lead — a
// caller that ends up invoking this repeatedly for what's logically the same conflict
// (a stuck poll cursor, a retried webhook, a double form-submit) must not re-blast the
// same inboxes each time. 15 minutes is generous enough that back-to-back retries within
// the same minute or two collapse into one email, while a genuinely new duplicate attempt
// later the same day still notifies.
const HARD_DUPLICATE_NOTIFY_COOLDOWN_MS = 15 * 60 * 1000;

function normalizeEmail(email) {
  return email ? String(email).trim().toLowerCase() : '';
}

function addMatch(matchesById, lead, rule) {
  const id = String(lead._id);
  if (!matchesById.has(id)) matchesById.set(id, { lead, rules: [] });
  const entry = matchesById.get(id);
  if (!entry.rules.includes(rule)) entry.rules.push(rule);
}

function tierFromRules(rulesFired) {
  if (rulesFired.some((r) => HARD_RULES.has(r))) return 'hard';
  if (rulesFired.some((r) => !HARD_RULES.has(r) && !REVIEW_RULES.has(r))) return 'soft';
  if (rulesFired.some((r) => REVIEW_RULES.has(r))) return 'review';
  return 'none';
}

// Evaluates all 7 blueprint duplicate rules against an incoming lead's details. Read-only
// — does not write anything. Returns { tier, rulesFired, matches }, where `matches` is
// [{ lead, rules }] so a caller/UI can show *why* each candidate was flagged.
export async function checkDuplicate({ name, email, phone, city, dob, parentMobile, altPhone, altEmail }) {
  const normalizedEmail = normalizeEmail(email);
  const normalizedPhone = normalizePhone(phone);
  const normalizedAltPhone = normalizePhone(altPhone);
  const normalizedAltEmail = normalizeEmail(altEmail);
  const normalizedParentMobile = normalizePhone(parentMobile);
  const trimmedName = (name || '').trim();

  const matchesById = new Map();

  // DUP-01 / DUP-02 — hard, exact mobile or email
  if (normalizedPhone || normalizedEmail) {
    const or = [];
    if (normalizedEmail) or.push({ email: normalizedEmail });
    if (normalizedPhone) or.push({ normalizedPhone });
    const hardMatches = await Lead.find({ $or: or, deletedAt: null });
    for (const lead of hardMatches) {
      if (normalizedEmail && lead.email === normalizedEmail) addMatch(matchesById, lead, DuplicateRules.EMAIL);
      if (normalizedPhone && lead.normalizedPhone === normalizedPhone) addMatch(matchesById, lead, DuplicateRules.MOBILE);
    }
  }

  // DUP-03 — same name + city
  if (trimmedName && city) {
    const nameCityMatches = await Lead.find({
      deletedAt: null,
      name: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i'),
      city: new RegExp(`^${escapeRegex(city.trim())}$`, 'i'),
    });
    for (const lead of nameCityMatches) addMatch(matchesById, lead, DuplicateRules.NAME_CITY);
  }

  // DUP-04 — same name + DOB
  if (trimmedName && dob) {
    const dobDate = new Date(dob);
    if (!Number.isNaN(dobDate.getTime())) {
      const nameDobMatches = await Lead.find({
        deletedAt: null,
        name: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i'),
        dob: dobDate,
      });
      for (const lead of nameDobMatches) addMatch(matchesById, lead, DuplicateRules.NAME_DOB);
    }
  }

  // DUP-05 — parent mobile matches another lead's parent mobile OR their own mobile
  // (detects families, not duplicates — see 12_BLUEPRINT_INTAKE_DUPLICATES.md).
  if (normalizedParentMobile) {
    const parentMatches = await Lead.find({
      deletedAt: null,
      $or: [{ parentMobile: normalizedParentMobile }, { normalizedPhone: normalizedParentMobile }],
    });
    for (const lead of parentMatches) addMatch(matchesById, lead, DuplicateRules.PARENT_MOBILE);
  }

  // DUP-06 — alternative contact cross-matched against primaries, both directions.
  // altEmail is stored lowercase/trimmed so it's directly queryable; altPhone isn't
  // digit-normalized in the schema, so that direction is compared in application code
  // against the small set of leads that actually have one set.
  const altOr = [];
  if (normalizedAltPhone) altOr.push({ normalizedPhone: normalizedAltPhone });
  if (normalizedAltEmail) altOr.push({ email: normalizedAltEmail });
  if (normalizedEmail) altOr.push({ altEmail: normalizedEmail });
  if (altOr.length) {
    const altMatches = await Lead.find({ deletedAt: null, $or: altOr });
    for (const lead of altMatches) addMatch(matchesById, lead, DuplicateRules.ALT_CONTACT);
  }
  if (normalizedPhone) {
    const leadsWithAltPhone = await Lead.find({ deletedAt: null, altPhone: { $ne: '' } }).select(
      'name email normalizedPhone altPhone city dob parentMobile'
    );
    for (const lead of leadsWithAltPhone) {
      if (normalizePhone(lead.altPhone) === normalizedPhone) addMatch(matchesById, lead, DuplicateRules.ALT_CONTACT);
    }
  }

  // DUP-07 — phonetic name match + matching last 4 mobile digits (transliteration
  // variants like Rahul/Rahool). Double Metaphone, not Soundex — Soundex is weak on
  // Indian names per the blueprint doc.
  if (trimmedName && normalizedPhone.length >= 4) {
    const last4 = normalizedPhone.slice(-4);
    const incomingCodes = doubleMetaphone(trimmedName);
    const last4Matches = await Lead.find({
      deletedAt: null,
      normalizedPhone: new RegExp(`${last4}$`),
    }).select('name email normalizedPhone city dob parentMobile');
    for (const lead of last4Matches) {
      const leadCodes = doubleMetaphone(lead.name || '');
      const phoneticMatch = incomingCodes.some((code) => code && leadCodes.includes(code));
      if (phoneticMatch) addMatch(matchesById, lead, DuplicateRules.PHONETIC);
    }
  }

  const matches = Array.from(matchesById.values());
  const rulesFired = [...new Set(matches.flatMap((m) => m.rules))];
  const tier = tierFromRules(rulesFired);

  return { tier, rulesFired, matches };
}

// Wraps checkDuplicate() with the mandatory audit log — written on every check
// regardless of outcome, including clean creates, per the blueprint's match-log spec.
// Returns the log's own id too, so the caller can backfill `incomingLeadId` once the
// lead it produced actually exists (see linkDuplicateLog below) — the check necessarily
// runs before creation, so that id isn't known yet at write time.
export async function checkAndLogDuplicate(input, channel) {
  const result = await checkDuplicate(input);

  const log = await DuplicateMatchLog.create({
    incomingName: (input.name || '').trim(),
    incomingMobile: normalizePhone(input.phone),
    incomingEmail: normalizeEmail(input.email),
    tier: result.tier,
    rulesFired: result.rulesFired,
    matchedLeadIds: result.matches.map((m) => m.lead._id),
    channel,
    actionTaken:
      result.tier === 'hard' ? 'blocked' : result.tier === 'none' ? 'created_clean' : 'created_flagged',
  });

  // ESC-04 (Escalation Matrix, U14) — a hard match is a synchronous block, never a
  // persisted Alert (ALT-01 is one of the "do not build a second copy" synchronous
  // rules), so it can't be picked up by escalationSweep.js. Notify directly here, the
  // one function all four intake channels already call.
  if (result.tier === 'hard') {
    const matchedLeadId = result.matches[0]?.lead?._id || null;
    const recentlyNotified = matchedLeadId && (await DuplicateMatchLog.exists({
      _id: { $ne: log._id },
      tier: 'hard',
      matchedLeadIds: matchedLeadId,
      createdAt: { $gte: new Date(Date.now() - HARD_DUPLICATE_NOTIFY_COOLDOWN_MS) },
    }));
    if (!recentlyNotified) {
      notifyRole('head_sales_center', {
        type: 'Escalation',
        title: 'Escalated: Duplicate hard match conflict',
        body: `A hard-duplicate match blocked intake for "${(input.name || '').trim()}" via ${channel} — existing lead(s): ${result.matches.map((m) => m.lead.leadCode).join(', ')}`,
        entityType: 'Lead',
        entityId: matchedLeadId,
      }).catch((err) => console.error('[notifications] hard-duplicate escalation failed:', err));
    }
  }

  return { ...result, logId: log._id };
}

// Call right after Lead.create() succeeds for a soft/review/none-tier result — no-op
// for a hard-tier check, since nothing was created.
export async function linkDuplicateLog(logId, leadId) {
  if (!logId) return;
  await DuplicateMatchLog.findByIdAndUpdate(logId, { incomingLeadId: leadId });
}

// Convenience for controllers: turns a checkDuplicate() result into the Lead fields a
// soft/review-tier create should carry (hard-tier results should never reach lead
// creation — the caller blocks before this point).
export function duplicateFieldsFromResult(result) {
  if (result.tier === 'soft') {
    return {
      duplicateFlag: 'ALERT',
      duplicateOfLeadId: result.matches[0]?.lead._id || null,
      duplicateNotes: `Possible duplicate — rules fired: ${result.rulesFired.join(', ')}`,
    };
  }
  if (result.tier === 'review') {
    return {
      duplicateFlag: 'REVIEW',
      duplicateOfLeadId: result.matches[0]?.lead._id || null,
      duplicateNotes: `Possible duplicate (phonetic match) — rules fired: ${result.rulesFired.join(', ')}`,
    };
  }
  return { duplicateFlag: 'No', duplicateOfLeadId: null, duplicateNotes: '' };
}
