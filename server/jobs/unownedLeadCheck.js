import Lead from '../models/Lead.js';
import { raiseAlert, autoResolveStale, TERMINAL_STATUSES } from './alertHelpers.js';

// ALT-09 — Critical, every 15 minutes (Q11, resolved 2026-07-31). A lead unowned for
// more than 4 hours needs a duty counsellor assigned (the rotating roster resolved for
// Q16 — this job only raises the alert; who's actually on duty today is a UI/roster
// concern, not this job's).
const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;

export async function unownedLeadCheck() {
  const cutoff = new Date(Date.now() - FOUR_HOURS_MS);
  const unowned = await Lead.find({
    assignedTo: null,
    deletedAt: null,
    isChurned: { $ne: true },
    status: { $nin: TERMINAL_STATUSES },
    createdAt: { $lte: cutoff },
  }).select('_id createdAt');

  let raised = 0;
  for (const lead of unowned) {
    const hours = Math.floor((Date.now() - lead.createdAt.getTime()) / (60 * 60 * 1000));
    // eslint-disable-next-line no-await-in-loop -- sweep job, sequential is fine at this scale
    const { created } = await raiseAlert('ALT-09', lead._id, `Unowned for ${hours}h — assign a duty counsellor`);
    if (created) raised += 1;
  }

  const resolved = await autoResolveStale('ALT-09', unowned.map((l) => l._id));
  return { checked: unowned.length, raised, resolved };
}
