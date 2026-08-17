import { env } from '../config/env.js';

// Shared helper for the CRM calling OUT to the tracker service — same X-Api-Key/JSON
// convention already proven in leadController.js#getTrackerMatches, extracted here so
// it isn't duplicated across every tracker-admin route that needs it (the bulk
// programme importer needs both a GET, for duplicate-checking, and repeated POSTs).
export async function trackerRequest(method, path, body) {
  if (!env.trackerBaseUrl || !env.trackerApiKey) {
    const err = new Error('Tracker integration is not configured');
    err.statusCode = 503;
    throw err;
  }

  let res;
  try {
    res = await fetch(`${env.trackerBaseUrl}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Api-Key': env.trackerApiKey },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30000),
    });
  } catch (err) {
    const wrapped = new Error(`Could not reach the tracker service: ${err.message}`);
    wrapped.statusCode = 502;
    throw wrapped;
  }

  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    // FastAPI's HTTPException responses are { "detail": "..." }.
    const message = payload?.detail || payload?.message || `Tracker returned an error (HTTP ${res.status})`;
    const err = new Error(typeof message === 'string' ? message : JSON.stringify(message));
    err.statusCode = res.status;
    throw err;
  }
  return payload;
}
