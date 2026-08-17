const steps = (names) => names.map(([name, stageLink, notes = ''], index) => ({
  order: index + 1, name, stageLink, mandatory: true, notes,
}));

export const countryProcesses = [
  {
    country: 'UK', region: 'Europe', visaType: 'Student visa',
    hrdaRequirement: 'No', apostilleRequirement: 'No',
    steps: steps([
      ['Profile & eligibility', 'PROFILED'], ['University shortlist', 'SHORTLIST'],
      ['Application + SOP/LOR', 'APPLICATION'], ['Offer / CAS', 'OFFER', 'CAS before visa'],
      ['Deposit + acceptance', 'ACCEPT_DEPOSIT'], ['Financials + TB + visa form', 'VISA_PREP', '28-day funds'],
      ['Visa file & biometrics', 'VISA_FILED'], ['Visa result + pre-departure', 'PRE_DEPARTURE'],
    ]),
  },
  {
    country: 'Germany', region: 'Europe', visaType: 'National visa',
    hrdaRequirement: 'Yes', apostilleRequirement: 'Yes',
    steps: steps([
      ['Profile & APS check', 'PROFILED', 'APS often required'], ['University shortlist', 'SHORTLIST'],
      ['Applications', 'APPLICATION'], ['Offer', 'OFFER'], ['Block account', 'ACCEPT_DEPOSIT'],
      ['HRDA + Apostille on academics', 'VISA_PREP', 'HRDA then Apostille'],
      ['Visa appointment & file', 'VISA_FILED'], ['Visa result + pre-departure', 'PRE_DEPARTURE'],
    ]),
  },
  {
    country: 'USA', region: 'North America', visaType: 'F-1',
    hrdaRequirement: 'No', apostilleRequirement: 'Sometimes',
    decisionStatus: 'confirmed',
    decisionNote: 'Resolved 2026-07-31 (Q6): Apostille starts unrequired (false) for every USA lead. A counsellor manually flags Lead.apostilleRequired true for a specific lead if their university needs it — see countryProcessEngine.js and Lead.apostilleRequired.',
    steps: steps([
      ['Profile', 'PROFILED'], ['Shortlist + tests', 'SHORTLIST'], ['Applications + essays', 'APPLICATION'],
      ['I-20', 'OFFER'], ['SEVIS + DS-160', 'VISA_PREP'], ['Visa interview', 'VISA_FILED'],
      ['Result + pre-departure', 'PRE_DEPARTURE'],
    ]),
  },
  {
    country: 'Canada', region: 'North America', visaType: 'Study Permit',
    hrdaRequirement: 'No', apostilleRequirement: 'No',
    steps: steps([
      ['Profile', 'PROFILED'], ['Shortlist', 'SHORTLIST'], ['Applications', 'APPLICATION'],
      ['Offer / LOA', 'OFFER'], ['PAL + GIC + funds', 'VISA_PREP', 'Province dependent'],
      ['Study permit file', 'VISA_FILED'], ['Result + pre-departure', 'PRE_DEPARTURE'],
    ]),
  },
  {
    country: 'Australia', region: 'Oceania', visaType: 'Subclass 500',
    hrdaRequirement: 'No', apostilleRequirement: 'No',
    steps: steps([
      ['Profile + GTE', 'PROFILED'], ['Shortlist', 'SHORTLIST'], ['Applications', 'APPLICATION'],
      ['Offer + CoE', 'OFFER'], ['GTE + financials + health', 'VISA_PREP'],
      ['Visa lodge', 'VISA_FILED'], ['Result + pre-departure', 'PRE_DEPARTURE'],
    ]),
  },
  {
    country: 'Ireland', region: 'Europe', visaType: 'Study visa',
    hrdaRequirement: 'No', apostilleRequirement: 'Yes',
    steps: steps([
      ['Profile', 'PROFILED'], ['Shortlist', 'SHORTLIST'], ['Applications', 'APPLICATION'],
      ['Offer', 'OFFER'], ['Apostille on academics', 'VISA_PREP', 'Often required'],
      ['Visa file', 'VISA_FILED'], ['Result + pre-departure', 'PRE_DEPARTURE'],
    ]),
  },
  {
    country: 'UAE', region: 'Middle East', visaType: 'Student residence',
    hrdaRequirement: 'Yes', apostilleRequirement: 'Yes',
    decisionStatus: 'confirmed',
    decisionNote: 'Resolved 2026-07-31 (Q7): UAE leads still pass through every one of the 16 pipeline stages — the gate (Chunk 9) keeps its no-skipping rule with zero exceptions. This country simply has no country-specific steps attached to DOCS_COLLECT/SHORTLIST/APPLICATION/ACCEPT_DEPOSIT, which become quick pass-throughs rather than genuinely skipped.',
    steps: steps([
      ['Profile', 'PROFILED'], ['Offer', 'OFFER'],
      ['HRDA + attestation + Apostille chain', 'VISA_PREP', 'Full chain critical'],
      ['Visa / residence', 'VISA_FILED'], ['Pre-departure', 'PRE_DEPARTURE'],
    ]),
  },
];
