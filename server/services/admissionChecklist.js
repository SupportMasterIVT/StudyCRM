import CountryProcess from '../models/config/CountryProcess.js';
import LeadDocument from '../models/LeadDocument.js';
import TestScore from '../models/TestScore.js';
import { LeadPipelineOrder } from '../models/Lead.js';
import { getExitReadiness } from './stageGate.js';

// Chunk 17 — the per-lead admission checklist: ordered country steps with progress,
// pending-document counts, HRDA/Apostille progress, and Can_Advance. Derived at read
// time (Shardul's decision A, resolved 2026-07-31), not a stored/synced record — the
// only way to structurally guarantee this chunk's own acceptance bar ("checklist and
// gate must never disagree"), since a derived value can't drift from its own source.
export async function getAdmissionChecklist(lead) {
  const country = (lead.targetCountry1 || '').trim();
  const countryProcess = country
    ? await CountryProcess.findOne({ country, active: true, decisionStatus: 'confirmed' })
    : null;

  const currentRank = LeadPipelineOrder[lead.status];
  const steps = (countryProcess?.steps || []).map((step) => {
    const stepRank = LeadPipelineOrder[step.stageLink];
    let status = 'Not Started';
    if (stepRank !== undefined && currentRank !== undefined) {
      if (currentRank > stepRank) status = 'Complete';
      else if (currentRank === stepRank) status = 'In Progress';
    }
    return {
      order: step.order,
      name: step.name,
      stageLink: step.stageLink,
      mandatory: step.mandatory,
      notes: step.notes,
      status,
    };
  });

  // Only requirement-instance rows (documentRequirement set) count toward the
  // checklist — an ad hoc upload isn't a tracked requirement, so it shouldn't affect
  // Docs_Pending/HRDA/Apostille progress.
  const requirementDocs = await LeadDocument.find({
    lead: lead._id,
    deletedAt: null,
    documentRequirement: { $ne: null },
  });
  const docsPending = requirementDocs.filter((d) => !['Verified', 'Waived', 'NotRequired'].includes(d.status)).length;
  const hrdaPending = !!lead.hrdaRequired && requirementDocs.some((d) => d.hrdaStatus === 'Pending');
  const apostillePending = !!lead.apostilleRequired && requirementDocs.some((d) => d.apostilleStatus === 'Pending');

  // Chunk 27 — advisory only, confirmed with the user: no per-university minimum-score
  // data exists anywhere in the blueprint to check a number against, so this is a
  // presence/validity signal, not a gate. canAdvance below is untouched by this.
  const testScoreReady = await TestScore.exists({ lead: lead._id, deletedAt: null, status: 'Valid' });

  // canAdvance is deliberately the SAME evaluation the gate itself uses
  // (getExitReadiness), never a parallel formula — reimplementing the blueprint's
  // "step Complete AND Docs_Pending=0 AND HRDA_Pending≠Yes AND Apostille_Pending≠Yes"
  // rule a second time here would risk exactly the disagreement the acceptance
  // criterion exists to prevent, the moment the gate's own rules evolve and this copy
  // doesn't. Calling the one gate function instead makes disagreement structurally
  // impossible.
  const readiness = await getExitReadiness(lead);

  return {
    country: countryProcess?.country || null,
    unsupportedCountry: !!country && !countryProcess,
    steps,
    docsPending,
    hrdaPending,
    apostillePending,
    testScoreReady: !!testScoreReady,
    canAdvance: readiness.ready,
    blockingReasons: readiness.failures,
  };
}
