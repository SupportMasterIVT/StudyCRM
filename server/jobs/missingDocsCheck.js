import Lead from '../models/Lead.js';
import PipelineStage from '../models/config/PipelineStage.js';
import { checkMandatoryDocuments } from '../services/stageGate.js';
import { raiseAlert, autoResolveStale } from './alertHelpers.js';

// ALT-06 — Medium, daily. "Mandatory documents pending beyond SLA" — uses
// PipelineStage.slaAlertDays (a softer, earlier threshold than stuckStageCheck's
// maxDays; both fields existed since Chunk 3 but were unused until this chunk).
// Reuses Chunk 18's exact checkMandatoryDocuments, the same function the real stage
// gate itself calls, so "missing" here can never mean something different than what
// actually blocks the lead from advancing.
export async function missingDocsCheck() {
  const stages = await PipelineStage.find({ active: true, slaAlertDays: { $gt: 0 }, terminal: false });

  const allFlaggedIds = [];
  let raised = 0;
  for (const stage of stages) {
    const cutoff = new Date(Date.now() - stage.slaAlertDays * 24 * 60 * 60 * 1000);
    // eslint-disable-next-line no-await-in-loop -- small, fixed-size list of stages
    const candidates = await Lead.find({
      status: stage.code,
      deletedAt: null,
      isChurned: { $ne: true },
      stageEnteredAt: { $lte: cutoff },
    });

    for (const lead of candidates) {
      // eslint-disable-next-line no-await-in-loop -- sweep job, sequential is fine at this scale
      const failures = await checkMandatoryDocuments(stage, lead);
      if (failures === null || failures.length === 0) continue;
      const names = failures.map((f) => f.item).join(', ');
      // eslint-disable-next-line no-await-in-loop
      const { created } = await raiseAlert('ALT-06', lead._id, `Mandatory documents still pending: ${names}`);
      if (created) raised += 1;
      allFlaggedIds.push(lead._id);
    }
  }

  const resolved = await autoResolveStale('ALT-06', allFlaggedIds);
  return { raised, resolved };
}
