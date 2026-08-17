import DocumentRequirement from '../models/config/DocumentRequirement.js';
import LeadDocument from '../models/LeadDocument.js';

// Chunk 16 — completes the country-change reconciliation Chunk 15 deliberately
// deferred (there was nothing to reconcile against until LeadDocument gained a real
// link to DocumentRequirement). Called from the same trigger point
// countryProcessEngine.js's derivation runs from: lead creation and any actual
// targetCountry1 change in updateLead.
//
// Generates/reconciles per-lead requirement-instance LeadDocument rows:
//  - General documents plus the lead's current target country's documents get a
//    Pending placeholder row (find-or-create — never duplicates an existing instance).
//  - A requirement-linked row whose country is neither General nor the lead's current
//    country gets marked NotRequired — unless it's already Verified or Waived, which
//    are preserved untouched (never delete, never silently discard real evidence).
//  - An already-existing row for a `Country-dep` requirement (DOC-GEN-02/03) has its
//    hrdaStatus/apostilleStatus RE-resolved against the lead's *current* flags, not
//    left stale from whatever country it was first generated under — e.g. a lead
//    moved from Germany (HRDA+Apostille required) to UK (neither) must stop showing
//    "Pending" HRDA on its academic transcripts. Same Verified/Waived protection
//    applies — a document already fully verified keeps its real, completed attestation
//    history rather than having it revised after the fact.
export async function syncDocumentRequirements(lead) {
  const country = (lead.targetCountry1 || '').trim();

  const applicableRequirements = await DocumentRequirement.find({
    active: true,
    country: country ? { $in: ['General', country] } : 'General',
  });

  const existingByRequirement = new Map(
    (await LeadDocument.find({ lead: lead._id, deletedAt: null, documentRequirement: { $ne: null } }))
      .map((d) => [String(d.documentRequirement), d])
  );

  const applicableIds = new Set(applicableRequirements.map((r) => String(r._id)));

  let createdCount = 0;
  let reresolvedCount = 0;
  for (const requirement of applicableRequirements) {
    // DOC-GEN-02/03's HRDA/Apostille are 'Country-dep' — resolved from the lead's own
    // flags (already stamped by countryProcessEngine.js), not a static value on the
    // requirement (Shardul's decision C, 2026-07-31).
    const hrdaStatus = resolveAttestationStatus(requirement.hrdaRequirement, lead.hrdaRequired);
    const apostilleStatus = resolveAttestationStatus(requirement.apostilleRequirement, lead.apostilleRequired);

    const existing = existingByRequirement.get(String(requirement._id));
    if (!existing) {
      // eslint-disable-next-line no-await-in-loop -- small, fixed-size list per lead (max ~15 rows)
      await LeadDocument.create({
        lead: lead._id,
        documentRequirement: requirement._id,
        name: requirement.name,
        status: 'Pending',
        hrdaStatus,
        apostilleStatus,
      });
      createdCount += 1;
      continue;
    }

    if (
      requirement.hrdaRequirement === 'Country-dep' &&
      !['Verified', 'Waived'].includes(existing.status) &&
      (existing.hrdaStatus !== hrdaStatus || existing.apostilleStatus !== apostilleStatus)
    ) {
      existing.hrdaStatus = hrdaStatus;
      existing.apostilleStatus = apostilleStatus;
      // eslint-disable-next-line no-await-in-loop -- same small, fixed-size list
      await existing.save();
      reresolvedCount += 1;
    }
  }

  const staleResult = await LeadDocument.updateMany(
    {
      lead: lead._id,
      deletedAt: null,
      documentRequirement: { $ne: null, $nin: [...applicableIds] },
      status: { $nin: ['Verified', 'Waived', 'NotRequired'] },
    },
    { $set: { status: 'NotRequired' } }
  );

  return { createdCount, reresolvedCount, markedNotRequiredCount: staleResult.modifiedCount };
}

function resolveAttestationStatus(requirementValue, leadFlag) {
  if (requirementValue === 'Yes') return 'Pending';
  if (requirementValue === 'Country-dep') return leadFlag ? 'Pending' : 'Not Required';
  return 'Not Required';
}
