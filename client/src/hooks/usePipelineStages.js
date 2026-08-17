import { useEffect, useState } from 'react';
import { listPipelineStages } from '../api/config';

// Config is effectively static (only changes via a seed re-run) and every Lead Detail
// panel open needs it — one shared fetch instead of one per mount.
let cachedPromise = null;
function fetchStages() {
  if (!cachedPromise) cachedPromise = listPipelineStages().then((d) => d.stages);
  return cachedPromise;
}

// Keyed by stage code for O(1) lookups from a lead's current status.
export function usePipelineStages() {
  const [stagesByCode, setStagesByCode] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetchStages().then((stages) => {
      if (cancelled) return;
      setStagesByCode(Object.fromEntries(stages.map((s) => [s.code, s])));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return stagesByCode;
}
