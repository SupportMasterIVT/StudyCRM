import Lead from '../models/Lead.js';
import PipelineStage from '../models/config/PipelineStage.js';

import { raiseAlert, autoResolveStale } from './alertHelpers.js';

// ALT-05 — Medium, daily. Days in stage exceeding the stage's own configured
// Max_Days (PipelineStage.maxDays) — a field that's existed on this config since
// Chunk 3 but had nothing consuming it until this job.
export async function stuckStageCheck() {
  const stages = await PipelineStage.find({ active: true, maxDays: { $gt: 0 }, terminal: false });

  const allStuckIds = [];
  let raised = 0;
  for (const stage of stages) {
    const cutoff = new Date(Date.now() - stage.maxDays * 24 * 60 * 60 * 1000);
    // eslint-disable-next-line no-await-in-loop -- small, fixed-size list of stages
    const stuck = await Lead.find({
      status: stage.code,
      deletedAt: null,
      isChurned: { $ne: true },
      stageEnteredAt: { $lte: cutoff },
    }).select('_id stageEnteredAt');

    for (const lead of stuck) {
      const days = Math.floor((Date.now() - lead.stageEnteredAt.getTime()) / (24 * 60 * 60 * 1000));
      // eslint-disable-next-line no-await-in-loop -- sweep job, sequential is fine at this scale
      const { created } = await raiseAlert('ALT-05', lead._id, `${days} day(s) in ${stage.name} (max ${stage.maxDays})`);
      if (created) raised += 1;
      allStuckIds.push(lead._id);
    }
  }

  const resolved = await autoResolveStale('ALT-05', allStuckIds);
  return { raised, resolved };
}
