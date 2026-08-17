import cron from 'node-cron';
import { unownedLeadCheck } from './unownedLeadCheck.js';
import { firstContactSla } from './firstContactSla.js';
import { overdueNextAction } from './overdueNextAction.js';
import { stuckStageCheck } from './stuckStageCheck.js';
import { missingDocsCheck } from './missingDocsCheck.js';
import { escalationSweep } from './escalationSweep.js';
import { scoreRecalcSweep } from './scoreRecalcSweep.js';
import { testScoreExpirySweep } from './testScoreExpirySweep.js';
import { mxchatPoll } from './mxchatPoll.js';

// Chunk 20 — in-process cron (node-cron), not a Redis-backed queue: these cadences
// (15-min/hourly/daily) are well within what an in-process scheduler handles fine at
// this scale, and this app has no Redis today. Render's free tier spinning down on
// inactivity would silently skip these while deployed there — deliberately NOT resolved
// here; hosting tier is a deploy-time decision (Chunk 37/39), not a blocker for
// building or locally testing the job logic itself (18_BLUEPRINT_BUILD_PLAN.md's own
// U13 note flags this).
export const JOBS = {
  'ALT-09': { fn: unownedLeadCheck, cron: '*/15 * * * *', label: 'Unowned lead check' },
  'ALT-03': { fn: firstContactSla, cron: '0 * * * *', label: 'First-contact SLA' },
  'ALT-04': { fn: overdueNextAction, cron: '0 2 * * *', label: 'Overdue next action' },
  'ALT-05': { fn: stuckStageCheck, cron: '0 2 * * *', label: 'Stuck stage check' },
  'ALT-06': { fn: missingDocsCheck, cron: '0 2 * * *', label: 'Missing docs check' },
  // U14 — Escalation matrix. Same cadence as ALT-09, the tightest existing window.
  'ESC-SWEEP': { fn: escalationSweep, cron: '*/15 * * * *', label: 'Escalation sweep' },
  // Chunk 24 — daily, off-peak from the 2am alert jobs above.
  'SCORE-SWEEP': { fn: scoreRecalcSweep, cron: '0 3 * * *', label: 'Lead score recalculation' },
  // Chunk 27 — daily, same off-peak cadence as SCORE-SWEEP.
  'TESTSCORE-SWEEP': { fn: testScoreExpirySweep, cron: '0 3 * * *', label: 'Test score expiry sweep' },
  // Chunk 35 — every minute, within 08_LEAD_CAPTURE_CHANNELS.md's own 60–120s target.
  // No-op (via isMxChatConfigured()) until real MxChat credentials are set.
  'MXCHAT-POLL': { fn: mxchatPoll, cron: '* * * * *', label: 'MxChat session poll' },
};

export function startScheduler() {
  for (const code of Object.keys(JOBS)) {
    cron.schedule(JOBS[code].cron, () => runJob(code));
  }
  console.log(`Alert scheduler started: ${Object.keys(JOBS).length} jobs`);
}

// Same code path the real cron trigger uses — also called directly by the manual
// POST /api/alerts/run-jobs endpoint (ops/testing), never a second implementation.
export async function runJob(code) {
  const job = JOBS[code];
  if (!job) throw new Error(`Unknown job: ${code}`);
  try {
    const result = await job.fn();
    console.log(`[alerts] ${job.label} (${code}):`, result);
    return result;
  } catch (err) {
    console.error(`[alerts] ${job.label} (${code}) failed:`, err);
    throw err;
  }
}

export async function runAllJobs() {
  const results = {};
  for (const code of Object.keys(JOBS)) {
    // eslint-disable-next-line no-await-in-loop -- five jobs, sequential avoids DB contention
    results[code] = await runJob(code);
  }
  return results;
}
