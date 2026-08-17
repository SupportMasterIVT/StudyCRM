import Lead from '../models/Lead.js';
import { raiseAlert, autoResolveStale, TERMINAL_STATUSES } from './alertHelpers.js';

// ALT-04 — High, daily. Next_Action_Date has passed.
export async function overdueNextAction() {
  const overdue = await Lead.find({
    nextFollowUpDate: { $ne: null, $lt: new Date() },
    deletedAt: null,
    isChurned: { $ne: true },
    status: { $nin: TERMINAL_STATUSES },
  }).select('_id nextFollowUpDate');

  let raised = 0;
  for (const lead of overdue) {
    const days = Math.floor((Date.now() - lead.nextFollowUpDate.getTime()) / (24 * 60 * 60 * 1000));
    // eslint-disable-next-line no-await-in-loop -- sweep job, sequential is fine at this scale
    const { created } = await raiseAlert('ALT-04', lead._id, `Next action overdue by ${days} day(s)`);
    if (created) raised += 1;
  }

  const resolved = await autoResolveStale('ALT-04', overdue.map((l) => l._id));
  return { checked: overdue.length, raised, resolved };
}
