import MxChatCursor from '../models/MxChatCursor.js';
import { isMxChatConfigured } from '../config/mxchat.js';
import { fetchNewMxChatSessions } from '../services/mxchatClient.js';
import { createLeadFromExternalSource } from '../services/leadIntakeService.js';

// Keeps MxChatCursor.processedSessionIds from growing forever. Comfortably above any
// realistic count of sessions the `since` window could return between polls.
const MAX_PROCESSED_SESSION_IDS = 2000;

// Chunk 35, Tier 1 — MxChat exposes no push/webhook mechanism for "a lead was just
// captured" (verified against its own docs — see mxchatClient.js), only a pull REST
// API, so polling is the only mechanism available, not a compromise. Reuses the
// existing node-cron JOBS registry (jobs/scheduler.js) rather than the doc's own
// suggestion of a bare `setInterval` — a deliberate, minor deviation for consistency:
// this app already has one proven scheduling/manual-trigger/error-visibility
// mechanism (runJob/runAllJobs, POST /api/alerts/run-jobs), and a second one just for
// this job would be an unforced duplication. `* * * * *` (every minute) is within the
// doc's own target cadence of 60–120 seconds.
export async function mxchatPoll() {
  if (!isMxChatConfigured()) return { skipped: true, reason: 'MxChat not configured' };

  const cursor = await MxChatCursor.findOneAndUpdate({}, {}, { upsert: true, new: true, setDefaultsOnInsert: true });

  let sessions;
  try {
    sessions = await fetchNewMxChatSessions({ since: cursor.lastProcessedAt });
  } catch (err) {
    cursor.lastError = err.message;
    cursor.lastRunAt = new Date();
    await cursor.save();
    console.error('[mxchat] poll failed:', err);
    return { error: err.message };
  }

  let created = 0;
  let skipped = 0;
  let latestTimestamp = cursor.lastProcessedAt;
  const alreadyProcessed = new Set(cursor.processedSessionIds);
  const newlyProcessed = [];

  for (const session of sessions) {
    if (!session.capturedAt || alreadyProcessed.has(session.sessionId)) {
      skipped += 1;
      continue;
    }
    newlyProcessed.push(session.sessionId);
    // Chunk 35 Part A-2 (08_LEAD_CAPTURE_CHANNELS.md) — MxChat's free lead-capture has
    // no consent-capture step in the chat flow today, so this is deliberately
    // `consent: false` (confirmed with the user), not assumed true. The lead still
    // enters the pipeline for a counsellor to follow up and capture real consent
    // directly — it just can't be emailed/marketed to until then (every other consent
    // gate in this app already enforces that on its own, nothing extra needed here).
    // eslint-disable-next-line no-await-in-loop -- polling job, sequential avoids DB contention
    const result = await createLeadFromExternalSource({
      name: session.name,
      email: session.email,
      phone: session.phone,
      source: 'wordpress_chatbot',
      formName: 'MxChat AI Chatbot',
      consent: false,
      extraMeta: { chatSessionId: session.sessionId },
    });
    if (result.created) created += 1;
    if (!latestTimestamp || session.capturedAt > latestTimestamp) latestTimestamp = session.capturedAt;
  }

  cursor.lastProcessedAt = latestTimestamp;
  cursor.lastRunAt = new Date();
  cursor.lastError = null;
  cursor.processedSessionIds = [...cursor.processedSessionIds, ...newlyProcessed].slice(-MAX_PROCESSED_SESSION_IDS);
  await cursor.save();

  return { processed: sessions.length, created, skipped };
}
