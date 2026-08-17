import LeadCounter from '../models/LeadCounter.js';

const DEFAULT_PREFIX = 'SATW';
const LEAD_CODE_PREFIXES = [DEFAULT_PREFIX, 'AGT', 'PRT'];
// Addendum, 2026-07-30 (15_BLUEPRINT_ALERTS_ROLES.md): a lead created by an Agent gets an
// AGT- code, a Partner gets PRT-; every other creating role keeps the original SATW-.
const ROLE_PREFIX = { agent: 'AGT', partner: 'PRT' };
const BUSINESS_TIME_ZONE = 'Asia/Kolkata';

export function leadCodePrefixForRole(role) {
  return ROLE_PREFIX[role] || DEFAULT_PREFIX;
}

export function getLeadCodeDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}${values.month}${values.day}`;
}

export function formatLeadCode(prefix, dateKey, sequence) {
  if (!LEAD_CODE_PREFIXES.includes(prefix)) {
    throw new TypeError(`Lead-code prefix must be one of ${LEAD_CODE_PREFIXES.join(', ')}`);
  }
  if (!/^\d{8}$/.test(dateKey)) {
    throw new TypeError('Lead-code date key must use YYYYMMDD format');
  }
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new TypeError('Lead-code sequence must be a positive integer');
  }
  return `${prefix}-${dateKey}-${String(sequence).padStart(4, '0')}`;
}

export function parseLeadCode(leadCode) {
  const match = /^(SATW|AGT|PRT)-(\d{8})-(\d+)$/.exec(String(leadCode || ''));
  if (!match) return null;
  return { prefix: match[1], dateKey: match[2], sequence: Number(match[3]) };
}

// SATW's counter document keeps its original un-prefixed `_id` (just the date key) —
// this predates the AGT/PRT prefixes (2026-07-30 addendum), and changing it now would
// silently start a fresh counter at 1, risking a collision with SATW codes already
// issued today. AGT/PRT get their own prefixed counters since nothing has ever used them.
function counterKey(prefix, dateKey) {
  return prefix === DEFAULT_PREFIX ? dateKey : `${prefix}-${dateKey}`;
}

export async function ensureLeadCounterAtLeast(prefix, dateKey, sequence) {
  await LeadCounter.updateOne(
    { _id: counterKey(prefix, dateKey) },
    { $max: { sequence } },
    { upsert: true }
  );
}

export async function generateLeadCode(prefix = DEFAULT_PREFIX, date = new Date()) {
  const dateKey = getLeadCodeDateKey(date);
  const counter = await LeadCounter.findOneAndUpdate(
    { _id: counterKey(prefix, dateKey) },
    { $inc: { sequence: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  return formatLeadCode(prefix, dateKey, counter.sequence);
}

export const LeadCodeTimeZone = BUSINESS_TIME_ZONE;
export const LeadCodePrefixes = LEAD_CODE_PREFIXES;
