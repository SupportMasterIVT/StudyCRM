import { createLeadFromExternalSource } from '../services/leadIntakeService.js';
import { ok } from '../utils/response.js';

// Idempotent by design (02_ARCHITECTURE.md rule 1): a retried/duplicate webhook fire for
// the same person (matched on email OR phone) resolves to the existing Lead instead of
// creating a second one. Chunk 35 — the actual create/dedup/consent/audit logic now
// lives in leadIntakeService.js, shared with the new MxChat poller; `consent` here is
// always `true` by the time this runs (wordpressLeadSchema requires it as a literal),
// so behavior for this path is unchanged from before the extraction.
//
// Chunk 34, 2026-08-07 — req.body may also carry the enquiry form's richer optional
// fields (already validated/coerced by wordpressLeadSchema); just forwarding the whole
// body through covers both the simple 5-field consultation form and the richer
// enquiry form with the same code path.
export async function handleWordPressLead(req, res) {
  const result = await createLeadFromExternalSource(req.body);
  // Paired with routes/webhooks.js's logIncomingWebhook — that logs what arrived,
  // this logs what happened to it, so both sides of "did my WP submission actually
  // create a new lead, or match an existing one" are visible in the same log stream
  // without needing a database query to find out.
  console.log(
    `[webhook] POST /wordpress result: created=${result.created} leadId=${result.lead._id} email=${result.lead.email}`
  );
  return ok(res, result, result.created ? 201 : 200);
}
