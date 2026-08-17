import Lead from '../models/Lead.js';
import { recalculateAndSaveLeadScore } from '../services/scoringEngine.js';

// SCORE-SWEEP — daily. The only way the time-based factors (inactivity penalty,
// intake-urgency window) can ever decay without a live event firing — same reasoning as
// Chunk 20's ALT-03/04/05/06 daily sweeps for their own time-based conditions. Excludes
// LOST/MERGED/ALUMNI (dead/closed) leads — no value recomputing a score nobody acts on.
export async function scoreRecalcSweep() {
  const leads = await Lead.find({
    deletedAt: null,
    status: { $nin: ['LOST', 'MERGED', 'ALUMNI'] },
  }).select('_id');

  let recalculated = 0;
  let changed = 0;
  for (const lead of leads) {
    // eslint-disable-next-line no-await-in-loop -- sweep job, sequential avoids DB contention
    const result = await recalculateAndSaveLeadScore(lead._id);
    if (result) {
      recalculated += 1;
      if (result.changed) changed += 1;
    }
  }

  return { recalculated, changed };
}
