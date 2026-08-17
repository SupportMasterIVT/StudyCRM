// `mandatory: Often/Conditional` stays `decisionStatus: 'pending'` — Q9 resolved the
// mechanism (a per-lead counsellor toggle) but that toggle isn't built yet (tracked for
// a future chunk); until then these still generate as per-lead requirement instances
// via leadDocumentEngine.js, just not gate-enforced. `Country-dep` is NOT a pending
// condition anymore — Shardul's decision C (2026-07-31) resolved it: DOC-GEN-02/03's
// per-lead HRDA/Apostille needs are resolved dynamically from the lead's own
// country-derived flags (Chunk 15's countryProcessEngine.js), not left unresolved.
const doc = (documentCode, name, country, category, requiredAtStage, mandatory, hrdaRequirement = 'No', apostilleRequirement = 'No', notes = '') => {
  const pending = mandatory === 'Often' || mandatory === 'Conditional';
  return {
    documentCode, name, country, category, requiredAtStage, mandatory,
    hrdaRequirement, apostilleRequirement, notes,
    ...(pending ? {
      decisionStatus: 'pending',
      decisionNote: 'Mandatory is Often/Conditional. Q9 (2026-07-31) resolved this to a per-lead counsellor toggle; the toggle UI itself is not yet built, so this document is not gate-enforced yet even though it does generate as a per-lead requirement instance.',
    } : {}),
  };
};

export const documentRequirements = [
  doc('DOC-GEN-01', 'Passport (6+ months)', 'General', 'Identity', 'DOCS_COLLECT', 'Yes'),
  {
    ...doc('DOC-GEN-02', 'Academic transcripts', 'General', 'Academic', 'DOCS_COLLECT', 'Yes', 'Country-dep', 'Country-dep'),
    decisionStatus: 'confirmed',
    decisionNote: 'Resolved 2026-07-31 (Shardul\'s decision C): one document, two attestation states — this row absorbs what were separate country-specific "duplicate" rows (Germany\'s old DOC-DE-03/04, UAE\'s old DOC-AE-02/03, Ireland\'s old DOC-IE-02). Its actual per-lead HRDA/Apostille requirement is resolved dynamically from the lead\'s own hrdaRequired/apostilleRequired flags (countryProcessEngine.js), not a static value here.',
  },
  {
    ...doc('DOC-GEN-03', 'Degree / provisional', 'General', 'Academic', 'DOCS_COLLECT', 'Yes', 'Country-dep', 'Country-dep'),
    decisionStatus: 'confirmed',
    decisionNote: 'Same resolution as DOC-GEN-02 — see its decisionNote.',
  },
  doc('DOC-GEN-04', 'English test', 'General', 'Test', 'SHORTLIST', 'Often'),
  doc('DOC-GEN-05', 'SOP', 'General', 'Application', 'APPLICATION', 'Often'),
  doc('DOC-GEN-06', 'LOR', 'General', 'Application', 'APPLICATION', 'Often'),
  doc('DOC-GEN-07', 'CV', 'General', 'Application', 'APPLICATION', 'Often'),
  doc('DOC-GEN-08', 'Photograph', 'General', 'Identity', 'DOCS_COLLECT', 'Yes'),
  doc('DOC-GEN-09', 'Proof of funds', 'General', 'Financial', 'VISA_PREP', 'Yes'),
  doc('DOC-UK-01', 'CAS letter', 'UK', 'Offer', 'VISA_PREP', 'Yes'),
  doc('DOC-UK-02', 'TB test', 'UK', 'Visa', 'VISA_PREP', 'Yes'),
  doc('DOC-DE-01', 'APS certificate', 'Germany', 'Academic', 'APPLICATION', 'Yes'),
  doc('DOC-DE-02', 'Blocked account', 'Germany', 'Financial', 'VISA_PREP', 'Yes'),
  // DOC-DE-03 ("Academics with HRDA") / DOC-DE-04 ("Academics with Apostille") retired
  // 2026-07-31 — both were the same physical document as DOC-GEN-02, just with
  // country-specific attestation values duplicated onto separate rows. See DOC-GEN-02's
  // decisionNote.
  doc('DOC-US-01', 'I-20', 'USA', 'Offer', 'VISA_PREP', 'Yes'),
  doc('DOC-US-02', 'SEVIS fee receipt', 'USA', 'Visa', 'VISA_PREP', 'Yes'),
  doc('DOC-US-03', 'DS-160 confirmation', 'USA', 'Visa', 'VISA_FILED', 'Yes'),
  doc('DOC-CA-01', 'LOA', 'Canada', 'Offer', 'VISA_PREP', 'Yes'),
  doc('DOC-CA-02', 'PAL if applicable', 'Canada', 'Visa', 'VISA_PREP', 'Conditional'),
  doc('DOC-CA-03', 'GIC proof', 'Canada', 'Financial', 'VISA_PREP', 'Often'),
  doc('DOC-AU-01', 'CoE', 'Australia', 'Offer', 'VISA_PREP', 'Yes'),
  doc('DOC-AU-02', 'GTE statement', 'Australia', 'Visa', 'VISA_PREP', 'Yes'),
  doc('DOC-AU-03', 'Health exam', 'Australia', 'Visa', 'VISA_PREP', 'Yes'),
  doc('DOC-IE-01', 'Offer letter', 'Ireland', 'Offer', 'VISA_PREP', 'Yes'),
  // DOC-IE-02 ("Apostilled academics") retired 2026-07-31 — same reasoning as DOC-DE-03/04.
  doc('DOC-AE-01', 'Offer letter', 'UAE', 'Offer', 'VISA_PREP', 'Yes'),
  // DOC-AE-02 ("HRDA attested academics") / DOC-AE-03 ("Apostille / MOFA chain") retired
  // 2026-07-31 — same reasoning as DOC-DE-03/04.
];
