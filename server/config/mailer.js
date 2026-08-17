const POSTMARK_API_URL = 'https://api.postmarkapp.com/email';

// Temporary kill switch — flip back to true to pause sending again. While true,
// isMailerConfigured() reports unconfigured so every call site's existing fallback
// kicks in (notifications go in-app-only, OTP/resend routes return a clean 503,
// Communication Templates' "Send Email" returns a clean 503) instead of attempting
// a Postmark call.
//
// 2026-08-13 — was briefly true after a MxChat poll cursor bug caused the same chat
// session to be rediscovered every poll cycle, re-firing the hard-duplicate escalation
// email each time (see jobs/mxchatPoll.js's processedSessionIds and duplicateEngine.js's
// HARD_DUPLICATE_NOTIFY_COOLDOWN_MS, both fixed same commit). Resumed once both were in.
const MAILER_PAUSED = false;

// Deliberately not part of config/env.js's required() checks — the server should still
// boot and serve every other feature if this isn't configured yet. notificationService.js
// checks isMailerConfigured() itself and falls back to in-app-only, same convention as
// config/cloudinary.js and isCloudinaryConfigured().
//
// 2026-08-07 — switched from raw SMTP (Hostinger) to Postmark's HTTP API. Render's
// outbound network couldn't reach Hostinger's SMTP host on port 587 over either IPv4
// (silently timed out, not just rejected) or IPv6 (no route) — confirmed in production
// logs, so this wasn't an IPv4-vs-IPv6 preference bug, the path itself was blocked
// (likely Hostinger not trusting a generic cloud/hosting-provider IP for SMTP, the same
// class of issue previously hit on BookNGo). An HTTPS API call on port 443 sidesteps
// that whole class of problem instead of continuing to fight SMTP networking.
export const isMailerConfigured = () =>
  !MAILER_PAUSED && Boolean(process.env.POSTMARK_API_TOKEN && process.env.POSTMARK_FROM);

export async function sendMail({ to, subject, text }) {
  if (!isMailerConfigured()) throw new Error('Mailer not configured');
  const res = await fetch(POSTMARK_API_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-Postmark-Server-Token': process.env.POSTMARK_API_TOKEN,
    },
    body: JSON.stringify({
      // A bare address inherits whatever display name is set on the Postmark sender
      // signature (account-level dashboard setting, outside this codebase) -- that
      // showed a personal name instead of the brand. Naming it explicitly here makes
      // every email this app sends show "StudyATW" regardless of that setting.
      From: `StudyATW <${process.env.POSTMARK_FROM}>`,
      To: to,
      Subject: subject,
      TextBody: text,
      MessageStream: 'outbound',
    }),
  });
  const data = await res.json().catch(() => ({}));
  // Postmark reports send failures (invalid/unverified sender, bad recipient, etc.) as
  // HTTP 200/422 with a non-zero ErrorCode in the body, not always as an HTTP error --
  // both are checked so a rejected send surfaces to the caller's catch block instead of
  // silently reporting success.
  if (!res.ok || data.ErrorCode) {
    throw new Error(data.Message || `Postmark send failed (HTTP ${res.status})`);
  }
  return data;
}
