import { useEffect, useState } from 'react';
import { listCountryProcesses } from '../api/config';

// Same shared-fetch-once pattern as usePipelineStages.js — config is effectively
// static, every Lead Detail panel open needs it.
let cachedPromise = null;
function fetchCountryProcesses() {
  if (!cachedPromise) cachedPromise = listCountryProcesses().then((d) => d.countryProcesses);
  return cachedPromise;
}

// Keyed by country name for O(1) lookups from a lead's targetCountry1.
export function useCountryProcesses() {
  const [byCountry, setByCountry] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetchCountryProcesses().then((countryProcesses) => {
      if (cancelled) return;
      setByCountry(Object.fromEntries(countryProcesses.map((c) => [c.country, c])));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return byCountry;
}
