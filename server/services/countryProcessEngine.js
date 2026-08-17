import CountryProcess from '../models/config/CountryProcess.js';

// Chunk 15 — the ONE place that turns a lead's Target_Country_1 into its HRDA/Apostille
// flags (same "one centralized X, never reimplement inline" convention as
// stageGate.js's own gate). `Yes` -> true, `No` -> false, `Sometimes` -> false (USA's
// Apostille — Q6, 18_BLUEPRINT_BUILD_PLAN.md: starts unrequired, a counsellor manually
// flags it required for a specific lead via the now-editable Lead.apostilleRequired
// field when their university needs it).
function resolveRequirement(value) {
  return value === 'Yes';
}

// A country with no CountryProcess row (or one still `decisionStatus: 'pending'`) falls
// back to no country-specific process at all — general documents only, no HRDA/Apostille
// stamping, lead still moves through the pipeline normally (Q8). Selection is never
// blocked.
export async function resolveCountryProcess(country) {
  const trimmed = (country || '').trim();
  if (!trimmed) {
    return { hrdaRequired: false, apostilleRequired: false, countryProcess: null };
  }

  const countryProcess = await CountryProcess.findOne({
    country: trimmed,
    active: true,
    decisionStatus: 'confirmed',
  });

  if (!countryProcess) {
    return { hrdaRequired: false, apostilleRequired: false, countryProcess: null };
  }

  return {
    hrdaRequired: resolveRequirement(countryProcess.hrdaRequirement),
    apostilleRequired: resolveRequirement(countryProcess.apostilleRequirement),
    countryProcess,
  };
}
