import { mxchatConfig } from '../config/mxchat.js';

// Chunk 35 — 2026-08-08: verified against the real, live studyatw.com MxChat install
// (real API token + site URL), not guessed. Confirmed real:
//   - `/wp-json/mxchat/v1/transcripts` is the correct path (the earlier default was an
//     educated guess against MxChat's public docs, which never named this path — it
//     happened to be right).
//   - The response is `{ total, count, limit, offset, items: [...] }` — `items` is a
//     FLAT LIST OF INDIVIDUAL MESSAGES (one row per bot/user turn, `role: 'bot'|'user'`),
//     not one row per conversation. Must be grouped by `session_id` to reconstruct a
//     conversation — the earlier `body.sessions || body.data` unwrapping was wrong and
//     would have silently returned zero leads forever against this real API.
//   - Every message row carries `user_email`/`user_name`/`user_identifier` (constant
//     across a session) and `timestamp` (a "YYYY-MM-DD HH:MM:SS" string). No phone
//     field exists anywhere in the real response — MxChat only asks for a mobile
//     number inside the free-text conversation itself, never as structured data, so
//     `phone` stays unset here, same as before this fix.
//   - `?since=<ISO date>` IS honored server-side (confirmed: an impossibly-recent
//     `since` value correctly returns 0 items) — safe to keep relying on for
//     incremental polling.
//   - `user_identifier: 'root'` marks a session from someone logged into WordPress as
//     an admin (e.g. testing the widget themselves), not a real anonymous site
//     visitor — confirmed live, the very first real session pulled from this account
//     was exactly that. Filtered out here so testing the chat widget doesn't spawn a
//     fake CRM lead every time.
export async function fetchNewMxChatSessions({ since } = {}) {
  const url = new URL(mxchatConfig.transcriptsPath, mxchatConfig.siteUrl);
  if (since) url.searchParams.set('since', since.toISOString());

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${mxchatConfig.apiToken}` },
  });

  if (!res.ok) {
    throw new Error(`MxChat API returned ${res.status} ${res.statusText}`);
  }

  const body = await res.json();
  const messages = Array.isArray(body) ? body : body.items || [];

  const bySession = new Map();
  for (const msg of messages) {
    if (!msg || !msg.session_id) continue;
    if (!bySession.has(msg.session_id)) bySession.set(msg.session_id, []);
    bySession.get(msg.session_id).push(msg);
  }

  return [...bySession.values()].map(parseSession).filter(Boolean);
}

// Pure and separately unit-tested (test/mxchatClient.test.js). Takes one session's
// full list of message rows (any order) and derives a single lead candidate from it.
export function parseSession(messages) {
  if (!Array.isArray(messages) || messages.length === 0) return null;
  const first = messages[0];
  if (first.user_identifier === 'root') return null; // logged-in WP admin/test session

  const email = first.user_email || null;
  const name = first.user_name || null;
  const sessionId = first.session_id || null;
  if (!email || !name || !sessionId) return null;

  const timestamps = messages.map((m) => new Date(m.timestamp)).filter((d) => !isNaN(d.getTime()));
  const capturedAt = timestamps.length ? new Date(Math.min(...timestamps.map((d) => d.getTime()))) : null;

  return { name, email, phone: '', sessionId, capturedAt };
}
