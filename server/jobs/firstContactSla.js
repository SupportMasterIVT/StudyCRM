import Lead from '../models/Lead.js';
import FollowUp from '../models/FollowUp.js';
import { hasElapsedWorkingDays } from '../utils/workingDays.js';
import { raiseAlert, autoResolveStale } from './alertHelpers.js';

// ALT-03 — High, hourly. "NEW without contact in 1 working day" (Q12 resolved
// 2026-07-31: ALT-03's working-day rule governs over TPL-01's literal 24h reading).
// "Contact" is reused from the same "zero FollowUp ever" definition
// leadController.getWorkspace's `unattended` flag already uses — no separate
// first-contact marker exists on Lead itself.
export async function firstContactSla() {
  const newLeads = await Lead.find({ status: 'NEW', deletedAt: null, isChurned: { $ne: true } }).select(
    '_id createdAt'
  );
  if (newLeads.length === 0) {
    const resolved = await autoResolveStale('ALT-03', []);
    return { checked: 0, raised: 0, resolved };
  }

  const contactedIds = new Set(
    (await FollowUp.distinct('lead', { lead: { $in: newLeads.map((l) => l._id) } })).map(String)
  );

  const overdue = newLeads.filter(
    (lead) => !contactedIds.has(String(lead._id)) && hasElapsedWorkingDays(lead.createdAt, 1)
  );

  let raised = 0;
  for (const lead of overdue) {
    // eslint-disable-next-line no-await-in-loop -- sweep job, sequential is fine at this scale
    const { created } = await raiseAlert('ALT-03', lead._id, 'New lead not yet contacted past the 1-working-day SLA');
    if (created) raised += 1;
  }

  // A NEW lead that's since been contacted, advanced, or churned should no longer carry
  // an open ALT-03 — "still overdue" is the only set that keeps the alert open.
  const resolved = await autoResolveStale('ALT-03', overdue.map((l) => l._id));
  return { checked: newLeads.length, raised, resolved };
}
