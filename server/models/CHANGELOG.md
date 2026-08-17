# Schema Changelog

## 2026-08-08 — MxChat Integration Verified and Fixed Against the Real Live API

**No schema changes.** The WordPress developer provided real `MXCHAT_API_TOKEN`/
`MXCHAT_SITE_URL` credentials, letting Chunk 35's previously-unconfirmed pieces
finally be tested against the real studyatw.com MxChat install rather than public
docs alone.

- **The guessed `/wp-json/mxchat/v1/transcripts` path was actually correct** —
  confirmed live (real 200 response, real data), not just plausible.
- **The response shape was wrong and would have silently returned zero leads
  forever**: real shape is `{ total, count, limit, offset, items: [...] }`, and
  `items` is a **flat list of individual chat messages** (`role: 'bot'|'user'`), one
  row per turn — not one row per conversation, as `body.sessions || body.data` had
  assumed. Fixed: `fetchNewMxChatSessions` now groups messages by `session_id` before
  handing each group to `parseSession`, which changed its own signature accordingly
  (takes a session's full message array, not one raw object).
- **Confirmed real fields, no longer guessed**: `user_email`/`user_name` (constant
  across a session's messages), `timestamp` (`"YYYY-MM-DD HH:MM:SS"`, parses fine).
  **No phone field exists anywhere in the real response** — MxChat only asks for a
  mobile number inside the free-text conversation itself, never as structured data,
  confirming the original "leave phone unset" fallback was correct, not overly
  cautious.
- **New real finding, handled**: `user_identifier: 'root'` marks a session from
  someone logged into WordPress as an admin (e.g. testing the chat widget
  themselves) — confirmed live, the very first real session pulled from this account
  was exactly that. `parseSession` now filters these out so testing the widget can't
  spawn a fake CRM lead.
- **`?since=<ISO date>` confirmed honored server-side** (an impossibly-recent value
  correctly returned 0 items) — safe to keep relying on for incremental polling, no
  client-side date filtering needed as a fallback.
- **Ran the real poll job against production data as a live end-to-end test** (with
  explicit user confirmation, since this creates real leads): of 12 real chat
  sessions in the account's history, 3 were admin/test sessions and 8 were visitors
  who chatted but dropped off before providing name/email — both categories
  correctly produced no lead, matching the "never fabricate a lead from an
  incomplete session" design already in place. The 2 sessions with complete info
  created 2 real leads (`source: 'wordpress_chatbot'`, `consentDataProcessing:
  false`, no phone) exactly as designed. A second poll run confirmed the cursor +
  duplicate detection correctly avoid reprocessing.
- `test/mxchatClient.test.js` rewritten against the confirmed real shape (message
  arrays, not single raw session objects); all 6 cases pass.

## 2026-08-08 — Production Bug Fixes From Real WordPress Traffic + Email Delivery Switch

**No schema changes.** All found and fixed from real Render production logs after the
WordPress developer's live enquiry-form code started sending real traffic, not from
code review alone.

- **PHP bridge silently discarded its own send result**: `studyatw_crm_send_lead()` in
  `wordpress-bridge/studyatw-crm-webhook.php` called `wp_remote_post()` without ever
  returning its value, so it always implicitly returned `null`. The WordPress
  developer's real, deployed code wraps every call in `if (is_wp_error($result))` to
  catch failures — `is_wp_error(null)` is always `false`, so that error-checking could
  never fire regardless of whether the webhook actually succeeded. Fixed (v2.5.0):
  `return wp_remote_post(...)` instead of a bare call.
- **Stale `targetCountry2` reference in the same bridge file**, missed when that field
  was renamed to `additionalTargetCountries` server-side the day before (2026-08-07):
  the bridge's docblock and `$optional_fields` array still referenced the old name.
  Fixed (v2.6.0) — array field handled separately from the generic
  `sanitize_text_field` loop since it's a list, not a single value.
- **The real enquiry form's "Preferred Countries" field is one comma-separated text
  box, not a multi-select** (confirmed with the user, not assumed) — `targetCountry1`
  now gets split server-side in `webhookValidators.js`'s `wordpressLeadSchema`: first
  value stays `targetCountry1` (drives HRDA/Apostille/document-checklist logic), any
  remaining values are appended to `additionalTargetCountries`. No WordPress-side
  change needed.
- **`express-rate-limit` was crashing the entire backend process on every real
  WordPress webhook request** — confirmed via Render's own restart banner
  (`Detected service running on port 5000`) appearing immediately after an uncaught
  `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR` exception in the log. Render's reverse proxy
  adds one hop to `X-Forwarded-For`; without `app.set('trust proxy', 1)` (now added in
  `app.js`), `express-rate-limit` can't safely resolve the real client IP and throws
  instead of just rate-limiting. The lead itself still got created before each crash,
  but the process then had to auto-restart every time.
- **A free-text "preferred callback time" value (e.g. "4pm") was rejecting the entire
  lead**, not just that one field: `preferredCounsellingDateTime` used
  `z.coerce.date()`, which throws on a plain time-of-day string, and that throw failed
  the whole `wordpressLeadSchema` object with a 400 — reproduced live with a real
  payload ("abs abs" never got created because of this). Fixed: an outer
  `z.preprocess` now strips an unparseable value before per-field validation runs and
  preserves the original text in `notes` instead of discarding it, so a real lead
  never again depends on that one optional field happening to parse.
- **LeadDetail.jsx was showing none of this newly-captured data**: 10th/12th
  marks/board/passing year were already being saved for WordPress leads
  (`leadIntakeService.js`), but the Education History section only rendered once
  `lead.highestQualification` was set — which WordPress leads never populate — so the
  data was invisible. Now falls back to showing 10th + 12th by default (confirmed via
  a DB check that no real lead actually depended on the old single generic
  `passingYear` fallback field anymore). `dob`/`gender`/`altPhone` — also captured on
  create but never shown or editable anywhere — added to Contact Information.
- **Transactional email switched from raw SMTP (Hostinger) to Postmark's HTTP API**:
  confirmed in production logs that Render's outbound network couldn't reach
  `smtp.hostinger.com:587` over IPv4 (`ETIMEDOUT`, silent — not just rejected) or IPv6
  (`ENETUNREACH`, no route) — nodemailer in this version ignores the transport-level
  `family` option entirely for its own DNS resolution, so forcing IPv4 there had no
  effect; the underlying path was blocked either way, most likely Hostinger not
  trusting a generic cloud/hosting IP for raw SMTP (same class of issue previously hit
  on BookNGo). `config/mailer.js` rewritten to call Postmark's REST API via native
  `fetch` instead of `nodemailer`; `sendMail({to, subject, text})`'s call signature is
  unchanged, so `studentProvisioning.js`, `notificationService.js`, and
  `commTemplateController.js` needed no changes. `nodemailer` removed from
  dependencies (also cleared the one high-severity `npm audit` warning that lived in
  one of its sub-dependencies). New env vars: `POSTMARK_API_TOKEN`, `POSTMARK_FROM`
  (replacing `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS`/`SMTP_FROM`). Postmark's
  free tier (100 emails/month, permanent, not a trial) allows up to 10 verified
  sending domains, so no conflict with only needing one; account approval (a one-time,
  account-wide review Postmark requires before sending to recipients outside its own
  verified domain) is still pending as of this entry.
- **`migrateTargetCountries.js --apply` run for real** (dry-run had been sitting
  confirmed-safe since 2026-08-07): migrated 4 real leads' `targetCountry2` value into
  `additionalTargetCountries`. Rollback backup written to
  `server/scripts/migration-backups/`, same convention as every prior migration.

## 2026-08-07 — Multiple Target Countries + Mandatory Parent Info (user-requested)

**Schema change**: `Lead.targetCountry2` (single string) removed; new
`Lead.additionalTargetCountries: [String]` (default `[]`) added. `targetCountry1` is
completely untouched — it stays the one "primary" field driving HRDA/Apostille
determination (`countryProcessEngine.js`), the auto-generated document checklist
(`leadDocumentEngine.js`), the `CONTACTED` pipeline stage's exit gate
(`stageGate.js`), lead scoring, exports, merge conflict detection, and
communication templates. Re-architecting all of that to handle several "driving"
countries at once was explicitly out of scope — the actual ask was letting a
student list more country *preferences*, not changing what drives the
country-specific machinery. `additionalTargetCountries` has none of that attached
to it, same as `targetCountry2` never did.

New shared `additionalCountriesField()` in `leadValidators.js`, reused by
`createLeadSchema`/`updateLeadSchema` (same file), `studentValidators.js`'s
`updateMyProfileSchema`, and `webhookValidators.js`'s `wordpressLeadSchema` — one
validation implementation instead of four that could drift. Accepts either a real
array or a single plain string (wrapped into a one-item array) — the internal Lead
forms always send an array, but a hand-coded WordPress form field naturally sends
just one string value, and requiring an array-shaped field on their side would have
been an unnecessary ask.

**New migration**: `scripts/migrateTargetCountries.js` (dry-run/apply/rollback,
same pattern as every prior status migration in this app) moves any existing
`targetCountry2` value into `additionalTargetCountries`, then removes the old
field. Reads/writes go through the raw MongoDB collection driver, not the Mongoose
model — `Lead.js`'s own `updateOne`/`find` would silently strip `targetCountry2`
now that it's not declared in the schema (Mongoose's default strict mode).

**Call sites updated** (renamed `targetCountry2` → `additionalTargetCountries`,
same shape/semantics otherwise): `leadController.js` (create/update),
`studentController.js` (`EDITABLE_PROFILE_FIELDS`), `LeadEditRequest.js`,
`mergeService.js`, `leadIntakeService.js` (today's WordPress webhook work, one day
old). Frontend: `LeadNew.jsx` and `StudentProfile.jsx` gained an add/remove list UI
(replacing the single fixed input) with their own `addTargetCountry`/
`updateTargetCountry`/`removeTargetCountry` handlers; `LeadDetail.jsx` gained a
dedicated `AdditionalCountriesField` component since the array shape doesn't fit
its existing single-value, metadata-driven field renderer.
`DuplicateQueue.jsx`/`EditRequestQueue.jsx`'s field-label maps updated to match —
their generic `String(value)` display fallback renders an array as a
comma-separated list, acceptable for these secondary admin review screens.

**Parent/Guardian info now mandatory — client-side only, manual Add Lead form
only (user decision)**: all three fields (Name/Mobile/Email) added to
`LeadNew.jsx`'s `REQUIRED_FIELDS` — same enforcement style as the existing
required set (name/email/phone/city), which is also client-side only. **No backend
schema change** — `parentName`/`parentMobile`/`parentEmail` stay optional in
`createLeadSchema`, matching how `phone`/`city` are already handled (server-
optional, client-required) rather than the stricter server-required pattern
`name`/`email` happen to use for other structural reasons. CSV import and the
WordPress webhook are completely unaffected — parent info stays optional on both.

## 2026-08-07 — WordPress Enquiry Form Rich Field Capture (Chunk 34 follow-up)

**No schema changes.** Every field mapped below already existed on `Lead` since
Chunk 2. Backend now deployed and live (`https://studyatw-crm.onrender.com`) — this
work inspected the real studyatw.com site directly and found two real forms
(`/Contact2/` — "Book a Free Consultation", 5 fields; `/enquiry-from/` — a much
richer academic/preference form) plus the MxChat chat widget (already covered by
Chunk 35's poller, not this).

- **Real gap found on the live site**: the enquiry form's only checkbox is an
  accuracy confirmation ("I confirm that all the details provided above are true"),
  **not data-processing consent** — confirmed by inspecting the page directly, not
  assumed. This form cannot honestly send `consent: true` until a real, separate
  consent checkbox is added — flagged to the WordPress developer, not silently
  worked around.
- `wordpressLeadSchema` extended with the enquiry form's rich optional fields
  (dob, gender, altPhone, preferredDegree, specialization, targetCountry1/2,
  targetIntake, budgetRange, tenth/twelfth marks+board+year,
  preferredCounsellingDateTime, notes) — all additive; the simpler 5-field
  consultation form is completely unaffected.
- **Deliberately not captured, no invented fields**: address (Lead has structured
  city/state, not free-text address), 10th/12th "major subjects" (no matching
  field — `qualificationSpecialization` is explicitly post-12th-only per its own
  existing code comment), individual per-subject marks (Physics/Chemistry/etc. —
  only an aggregate 12th mark exists), entrance/language-proficiency/management
  exam scores (conceptually belong on the separate `TestScore` model, Chunk 27 —
  auto-creating those correctly needs more care than a quick webhook mapping,
  left as a real follow-up chunk rather than bundled in here), visa rejection
  history, abroad travel history. These stay something a counsellor asks about
  directly during CONTACTED/PROFILED — the actual point of those pipeline stages.
- New `normalizeDegreeLabel()` in `leadIntakeService.js` maps the form's raw
  option text ("Bachelor's / UG") to `Lead.targetCourseLevel`'s real enum value —
  done server-side (not in WordPress PHP) specifically so it's covered by our own
  test suite (`test/leadIntakeService.test.js`, 4 tests) rather than living as
  untested logic on the WordPress side. An unrecognized non-empty label maps to
  `'Other'` rather than being dropped — something was selected, just not
  something we have an exact enum value for.
- `createLeadFromExternalSource` now also: stamps `hrdaRequired`/`apostilleRequired`
  and generates the country-specific document checklist
  (`syncDocumentRequirements`) at creation when `targetCountry1` is known — same
  behavior `leadController.createLead` already has for manual intake, now
  extended to this path too. Maps "Preferred Counselling Date/Time" straight to
  `Lead.nextFollowUpDate`. "Questions or Doubts" free text is logged as an
  `ActivityLog` `Note` entry, **not** a `FollowUp` — `FollowUp.counselor` is a
  required field and there's no authenticated counsellor on this external-intake
  path; same actor-less-write pattern Chunk 31's student-portal writes already
  use.
- `wordpress-bridge/studyatw-crm-webhook.php` gained a concrete, form-specific
  integration example for the enquiry form (not just the generic template
  patterns), and a drafted consent-checkbox snippet for the WordPress developer
  to review before adding it to the real form.

## 2026-08-06 — WordPress Form Completion + MxChat Integration (Chunks 34/35)

**Chunk 34 — real bug found and fixed, not new schema.** `wordpress-bridge/
studyatw-crm-webhook.php` predated Chunk 5's consent requirement by one day
(written 2026-07-28, consent required 2026-07-29) and never sent a `consent` field
at all — meaning any form wired up exactly per its own documented instructions would
have had every real submission rejected (400). Fixed in v2.1.0: `studyatw_crm_send_
lead()` now accepts and forwards `$data['consent']`, and all three example
integration patterns show passing a checkbox's real value through. This is the one
concrete deliverable of Chunk 34 that's ours to ship — actually wiring specific real
forms remains blocked on the WordPress developer telling us which forms exist and
how each is built (`Context/08_LEAD_CAPTURE_CHANNELS.md`'s Part B, still open).

**Chunk 35 — MxChat polling infrastructure, one piece honestly unconfirmed.**
- New `MxChatCursor` model — single document tracking `lastProcessedAt`/
  `lastRunAt`/`lastError`. No history needed, just where the poller left off.
- New `server/config/mxchat.js` — same optional-until-configured convention as
  `mailer.js`/`cloudinary.js`; the poller just skips itself with nothing set.
- **New `server/services/leadIntakeService.js`** — extracted `createLeadFromExternal
  Source` out of `webhookController.handleWordPressLead` so the WordPress webhook and
  the new MxChat poller share one dedup/consent/audit implementation instead of two
  that could drift. `webhookController.js` now calls it directly; behavior for the
  webhook path is unchanged (its `consent` is always `true` by the time it runs,
  enforced by `wordpressLeadSchema`'s literal-`true` check upstream).
- **`provisionStudentForLead` now only fires when `consent` is true** (a behavior
  change from before the extraction, deliberate): auto-creating a student portal
  login and emailing credentials is itself a data-processing action, and doing that
  off an unconsented capture would undermine the reason consent gating exists. Only
  affects the new MxChat path today — the webhook path's consent is always true, so
  its behavior is unchanged.
- **MxChat consent — confirmed with the user, not assumed**: MxChat's free
  lead-capture has no consent-capture step in the chat flow. `mxchatPoll.js` creates
  the Lead anyway (so a counsellor can follow up) but with `consentDataProcessing:
  false` — every existing consent gate elsewhere in this app (comms templates,
  student auto-provisioning) already blocks on that correctly, no special-casing
  needed here.
- **New `server/services/mxchatClient.js` — the resource path and response field
  names are honestly unconfirmed, not guessed and presented as verified.** Checked
  MxChat's actual public documentation directly (mxchat.ai/documentation/
  mxchat-core): bearer-token auth and the `/wp-json/mxchat/v1/` namespace are
  confirmed real; the exact transcripts-listing path and response JSON shape are not
  published anywhere. `mxchatConfig.transcriptsPath` defaults to a REST-conventional
  guess, overridable via `MXCHAT_TRANSCRIPTS_PATH` with no code change once the real
  path is confirmed (from that site's own Settings → API Access page, which
  typically shows a concrete example, or MxChat support). `parseSession` (the one
  piece that's pure and unit-tested — `test/mxchatClient.test.js`) defensively tries
  several plausible field-name variants for the same reason, and returns `null`
  (never a fabricated lead) when email/name/session id can't be found under any of
  them.
- New `MXCHAT-POLL` entry in `jobs/scheduler.js`'s existing `JOBS` registry, `* * *
  * *` (every minute) — a deliberate, minor deviation from `08_LEAD_CAPTURE_
  CHANNELS.md`'s own suggestion of a bare `setInterval`: this app already has one
  proven scheduling/manual-trigger/error-visibility mechanism (`runJob`/
  `runAllJobs`, `POST /api/alerts/run-jobs`), reusing it avoids an unforced second
  one. Every-minute cadence is within the doc's own 60–120s target.
- New env vars: `MXCHAT_API_TOKEN`, `MXCHAT_SITE_URL`, `MXCHAT_TRANSCRIPTS_PATH`
  (optional override).
- **Not yet possible to verify live against a real MxChat install** — no real
  credentials exist in this environment. Verified instead: the job correctly
  no-ops (`{ skipped: true }`) with nothing configured, and `parseSession`'s 7 unit
  tests pass.

## 2026-08-06 — Student Document Exchange (Chunk 33)
- **No schema changes.** `LeadDocument` (Chunk 16/18) already had every field this
  chunk needed. Gated on approval per this doc's own "If approved, build:" framing and
  `Pages.md`'s S4 open question ("Read-only, or can the student upload their own
  documents here? Not yet decided") — approved by the user this session before work
  began.
- New `getMyDocuments`/`uploadMyDocument` in `studentController.js` deliberately
  mirror `leadDocumentController.js`'s `uploadLeadDocument` mechanics as closely as
  possible (same Cloudinary folder/helpers, same `leadDocumentId` "fill an existing
  row" path for replacement uploads, same forced `status: 'Received'`) so a
  student-originated document behaves identically to a counselor-originated one from
  the reviewing counselor's point of view.
- **Students never set `status` themselves — no `status` field is even accepted.**
  Upload always lands at `'Received'`. Verify/Reject/Waive stay exclusively
  counselor-driven via the existing employee route; the existing employee Attachments
  UI simply starts seeing student-uploaded rows to review, no employee-side code
  changes needed. This is what makes "Rejection feedback" a real counselor judgment
  the student then reads, not a self-certifying loophole.
- **Ownership enforced structurally, not by trusting client input**: the lead is
  always the caller's own resolved lead (`requireOwnLead`), never a client-supplied
  id. The `leadDocumentId` replacement path is scoped to `{ _id, lead: lead._id,
  deletedAt: null }` — a student cannot pass another lead's document id to overwrite
  its file.
- **`uploadMyDocumentSchema` is deliberately narrower than the employee-side
  `uploadLeadDocumentSchema`**: no `apostilleStatus`/`hrdaStatus` fields. Those are a
  counselor attestation judgment, not something a student self-declares. `.strict()`
  means a request naming them is rejected outright (400) rather than silently
  accepted and ignored — same login-identity-protection pattern as
  `updateMyProfileSchema` (Chunk 31).
- Both requirement-slot fills (`leadDocumentId` against an existing `Pending`/
  `Rejected` row) and ad hoc uploads (student-provided `name`, no requirement link)
  are allowed — matches the employee's own ad hoc upload capability. `LeadDocument.
  uploadedBy` refs `Counselor` and is left unset for student-originated rows (same
  precedent as `ActivityLog.performedBy` in Chunks 31/32); the actual actor is
  recorded via `ActivityLog.meta.uploadedByStudent` instead. Download is allowed at
  any status, not gated to `Verified` only — it's the student's own uploaded file.
- New routes on `server/routes/students.js` (both `requireAuth(['student'])`):
  `GET /me/documents`, `POST /me/documents` (multipart, reuses the existing
  `upload.single('file')` middleware).

## 2026-08-06 — Student Application View (Chunk 32)
- **No schema changes.** `Application` (Chunk 22) and `ActivityLog` (Chunk 12) already
  had every field this chunk needed.
- `getMyDashboard` extended to surface fields `getAdmissionChecklist(lead)` already
  computed on every dashboard load but previously discarded: `admissionSteps` (the real
  per-country named checklist from `CountryProcess`, e.g. "University shortlist",
  "Offer / CAS" — distinct from the dashboard's own generic 6-milestone stepper, which
  stays unchanged since it degrades gracefully for unsupported countries where
  `admissionSteps` is empty), `docsPending`, `hrdaPending`, `apostillePending`,
  `testScoreReady`. No new query — same `checklist` object the existing `pendingItems`
  already came from.
- New `getMyApplications` (`GET /me/applications`) — read-only mirror of
  `ApplicationDetail.jsx`'s full field set minus `counselor` (internal identity) and
  `lead` (already scoped to the caller's own). New `STUDENT_APPLICATION_STATUS_LABELS`
  translates the 11-value blueprint workflow (`cas_i20_coe_issued`, etc.) into plain
  phrasing, same pattern as the existing `STUDENT_STAGE_LABELS`.
- New `getMyActivity` (`GET /me/activity`) — the first "read-only activity summary" for
  a student anywhere in this app; no precedent existed. **Deliberately restricted to
  `STUDENT_SAFE_ACTIVITY_TYPES = ['StageChange', 'DocVerified']`, a documented,
  conservative interpretation, confirmed with the user**: `Call`/`WhatsApp`/`Email`/
  `Meeting`/`Note` entries carry a counselor's actual free-text interaction notes as
  their `subject` (`leadController.createFollowUp`) — e.g. real call commentary — which
  is not appropriate to surface to the student they're about. Internal-workflow types
  (`Merge`, `Alert`, `EditRequested`/`Approved`/`Rejected`, `Lost`, `Reopen`, `Created`,
  `TaskComplete`) are excluded outright. `StageChange` entries are further filtered to
  only ones where the student-facing label actually changed — `STUDENT_STAGE_LABELS`
  collapses several internal stages onto the same phrase (`NEW`/`CONTACTED`/`PROFILED`
  all read "Getting Started"), so an internal-only substage move would otherwise render
  as a confusing no-op "Getting Started → Getting Started" entry.
- New routes on `server/routes/students.js` (both `requireAuth(['student'])`):
  `GET /me/applications`, `GET /me/activity`.

## 2026-08-06 — Student Profile and Consent (Chunk 31)
- **No schema changes.** Every field this chunk touches already existed: the editable
  profile subset lives on `Lead` (identity/contact/location/academic/target-study/parent
  fields, all from Chunk 2), the three consent flags are Chunk 5's, and the audit trail
  is Chunk 12's existing immutable `ActivityLog` — this chunk is new routes/logic only.
- New `EDITABLE_PROFILE_FIELDS` allowlist in `studentController.js` — everything a
  student may view/edit about their own linked `Lead`. Deliberately excludes `email`
  (the student's login identity — see login-identity protection below) and every
  pipeline/ownership/scoring/duplicate/application field, which stay server-owned.
  `updateMyProfileSchema` (`studentValidators.js`) reuses `leadValidators.js`'s
  `EDUCATION_CASCADE_FIELDS`/`optionalTrimmed`/`emptyToUndefined` (now exported from
  there) rather than redefining the same 18 academic-cascade fields a second time.
- **Login-identity protection enforced at the schema boundary, not the controller**:
  `updateMyProfileSchema` is `.strict()`, so a request that includes `email` (or any
  other unlisted key) is rejected with 400 by `middleware/validate.js` before the
  controller ever runs — not a silently-dropped field.
- **"Contact preferences" interpreted as the two existing informational consent flags**
  (`consentMarketing`, `consentShareUniversity`) rather than a new dedicated field — no
  separate preference concept exists anywhere in the blueprint or current schema.
  `updateMyConsentSchema` only accepts these two.
- **`consentDataProcessing` stays read-only through this surface — a deliberate,
  documented scope decision, confirmed with the user.** It gates lead/account validity
  elsewhere in the app (every intake channel's creation check); a student silently
  unsetting it via self-service PATCH has downstream effects (duplicate/stage-gate
  logic, account validity) nothing in this codebase is designed to handle yet. Shown
  read-only in `getMyProfile`'s `consent` block; withdrawing it is a "contact support"
  action, not built here.
- **"Consent history" reuses the existing immutable `ActivityLog` — no second audit
  collection.** `updateMyConsent` stamps changed consent fields as one `ActivityLog`
  entry per request (`activityType: 'Note'`, the same honest catch-all Chunks 22/23/25
  use for events with no dedicated blueprint taxonomy value), with `meta.kind:
  'ConsentChange'` as a queryable marker — no change to the closed `ActivityTypes` enum.
  `getMyConsentHistory` is just `ActivityLog.find({ entityType: 'Lead', entityId,
  'meta.kind': 'ConsentChange' })`, one real source of truth, same principle as
  `admissionChecklist.js` reusing `stageGate.js`'s own gate rather than a parallel one.
- `updateMyProfile` writes one combined `ActivityLog` entry per request (mirrors
  `leadController.updateLead`'s own plain-field-edit case) rather than one per field —
  editing five academic fields in one save is one real event, not five. `performedBy`
  is left unset (it refs `Counselor`, and a student isn't one — same precedent as
  `authController.studentRegister`'s student-portal-signup log); `meta.updatedByStudent`
  carries the actual actor instead.
- New `changeMyPassword`: `bcrypt.compare` against `Student.passwordHash` then
  `bcrypt.hash(newPassword, 10)`, mirroring `employeeLogin`'s compare-then-hash pattern
  — the first student-facing password-change endpoint in this app (no prior precedent
  existed anywhere, only signup/login hashing). Logs an `ActivityLog` `Note` with no
  password values in `meta`.
- New routes on `server/routes/students.js` (all `requireAuth(['student'])`):
  `GET/PATCH /me/profile`, `GET /me/consent-history`, `PATCH /me/consent`,
  `PATCH /me/password`.

## 2026-08-03 — Student Account Auto-Provisioning (Chunk 30a)
- No schema changes — `Student.lead`/`isActive`/`deletedAt` already existed, unused
  by any route except `studentLogin`'s read.
- New `server/services/studentProvisioning.js#provisionStudentForLead(lead)`, the one
  place this logic lives, wired into the 3 staff-facing intake paths that create a
  `Lead` directly: `leadController.createLead` (manual), `leadImportController.commitImport`
  (CSV/Excel, per row), `webhookController.handleWordPressLead` (WordPress). Never
  wired into the hard-duplicate early-return branch in any of the 3 (no new `Lead`
  created there, so nothing to provision for) or into `authController.studentRegister`
  (self-registration already creates its own `Student` with a student-chosen password
  before the `Lead` exists — double-wiring would double-create/re-email).
- **Existing-email reuse rule**: `Student.email`'s unique index isn't scoped to
  `deletedAt`, so an old soft-deleted `Lead`'s still-existing `Student` can collide
  with a brand-new `Lead` that legitimately shares that email (Lead-level duplicate
  detection excludes soft-deleted leads, so this doesn't get caught upstream).
  `provisionStudentForLead` `findOne`s by email first; if found, reuses it (no new
  password, no email — they already have working credentials) and only sets
  `student.lead` if it was previously unset, so an already-linked student's dashboard
  lead is never silently repointed.
- **Never throws — a deliberate, explicit deviation from this codebase's usual
  fire-and-forget side-effect convention** (`recalculateAndSaveLeadScore(...).catch(...)`,
  uncalled-back `notifyCounselor(...)`). Callers `await` `provisionStudentForLead`
  directly instead of firing it off, so the `Student` row reliably exists by the time
  the HTTP response returns (needed for the admin list and for live verification); the
  "never blocks lead creation" guarantee holds because the function's own outer
  try/catch means it cannot throw — a `sendMail` failure or a duplicate-key race is
  logged and swallowed, not surfaced.
- Credentials email reuses `config/mailer.js`'s `sendMail`/`isMailerConfigured()`
  directly, not `notificationService.js`'s `notifyCounselor`/`notifyRole` — those are
  hard-wired to the `Counselor` collection (`Notification.recipient` refs `Counselor`,
  `type` enum is only `Assignment`/`Escalation`), not reusable for a student as-is, and
  extending that schema was out of scope for "reuse existing email delivery."
- New admin Student Management: `GET /api/students` (`canSeeAll`-gated, all students,
  populated `lead`, no `isActive`/`deletedAt` filter so deactivated accounts stay
  visible) and `PATCH /api/students/:id` (`canSeeAll`-gated, `{ isActive }` toggle).
  `server/routes/students.js`'s previous blanket `router.use(requireAuth(['student']))`
  was replaced with per-route auth, since it would otherwise 403 these new
  employee-facing routes.
- **Deactivation sets `isActive: false` only — a deliberate deviation from this
  chunk's own roadmap text** (`19_IMPLEMENTATION_CHUNKS.md` originally said
  `isActive` + `deletedAt`). Confirmed with the user 2026-08-03: setting `deletedAt`
  would make a deactivated student vanish from `GET /api/students` under this app's
  usual `deletedAt: null` list-filter convention, undermining "reversible, record
  stays visible" — the same reasoning `counselorController.updateCounselor` already
  follows (`isActive` only; `deletedAt` reserved for true removal). `studentLogin`
  already blocks fully on `!student.isActive`, independent of `deletedAt`, so nothing
  is lost. A reactivate (`{ isActive: true }`) is the same one endpoint, so it's
  included rather than being one-way-only.
- **Confirmed out of scope, not built**: backfill provisioning for `Lead`s that
  existed before this chunk shipped (mass-emailing brand-new credentials to
  potentially stale historical leads is a distinct, riskier action than provisioning
  at genuine new-intake time, and isn't what "on lead creation" asks for); a
  password-change endpoint (Chunk 31, not built yet); hard-delete for `Student`
  (matches every other model's soft-delete-only convention, and the roadmap text
  explicitly says "Deactivate, not destroy").
- Frontend: new `client/src/pages/Students.jsx` (`canSeeAll`-gated route + nav entry),
  a plain table + Deactivate/Reactivate action per row, following `PendingApprovals.jsx`'s
  exact shape (no create/edit form — there's nothing to create here, only provision-then-manage).
- **Browser-tested, not just backend-verified**: real Chromium (Playwright) against the
  live dev servers, logged in as a real `canSeeAll` employee. Caught one real bug this
  way that the backend HTTP tests couldn't see — `handleDeactivate` originally called
  `confirmDeleteToast`, which hardcodes its confirm button to the label "Delete"
  regardless of the message text, so the confirmation prompt for a reversible
  deactivate would have shown a "Delete" button. Fixed to call `confirmActionToast`
  directly with `confirmLabel: 'Deactivate'` (still `danger: true` for the red
  styling). Re-verified in-browser after the fix: the Students page lists real
  accounts, the confirm toast now correctly reads "Deactivate", and clicking it
  flips the row to an "Inactive" badge with a "Reactivate" button in place, no
  console errors. (A real seeded student account got toggled off during this
  browser test and was immediately reactivated back to its original state before
  finishing — not left deactivated.)

## 2026-08-03 — Configuration Management (Chunk 30)
- No schema changes. Chunk 30's 6 bullets each map to an existing config model —
  `CommTemplate` (Chunk 26) and `CommissionRate` (Chunk 23a) were already fully
  `canEditConfig`-gated editable; this chunk replicates that exact pattern for the
  remaining 5 (`PipelineStage`, `CountryProcess`, `DocumentRequirement`, `AlertRule`,
  `ScoringFactor`). `AlertRule` had **zero** routes/controllers before this chunk, not
  even a read endpoint.
- **Deliberately narrow, whitelisted edit surface per model** — only fields with no
  other code hardcoding against them as an identity/structural key:
  - `PipelineStage`: `maxDays`/`slaAlertDays` (the real thresholds `stuckStageCheck.js`/
    `missingDocsCheck.js` already read live), `allowedNextStages` (validated against
    `Lead.js`'s own `LeadStatuses`), `requiredFieldsToExit` (validated against a
    whitelist mirrored from `stageGate.js`'s own `FIELD_CHECKS`/`ASYNC_FIELD_CHECKS`
    keys — an unrecognized key would otherwise hit that gate's own "fail closed"
    behavior with no visible reason), `requiredDocsToExit`, `active`. `code`/`order`/
    `name`/`terminal`/`ownerRole` stay read-only — `Lead.js`'s `PIPELINE_ORDER`,
    `StatusBadge.jsx`'s color map, and churn logic all hardcode against the known 16
    stage codes.
  - `CountryProcess`: `hrdaRequirement`/`apostilleRequirement`/`decisionStatus`/
    `decisionNote`/`active`. `country` stays read-only (the key
    `countryProcessEngine.js` looks up by). `steps` (the ordered checklist array)
    stays read-only display — a real sub-form builder, deferred.
  - `DocumentRequirement`: `mandatory`/`hrdaRequirement`/`apostilleRequirement`/
    `decisionStatus`/`decisionNote`/`notes`/`active`. `documentCode`/`country`/
    `requiredAtStage`/`category` stay read-only (query keys `leadDocumentEngine.js`/
    `stageGate.js`'s `checkMandatoryDocuments` filter by).
  - `AlertRule`: `severity`/`notify`/`decisionStatus`/`decisionNote`/`active`.
    `alertCode`/`mechanism`/`condition`/`type`/`cadence` stay read-only (no job
    re-reads them at runtime — editing wouldn't change actual behavior, only the
    record's own description of itself).
  - `ScoringFactor`: `points`/`maxPoints`/`active`. `factorCode` stays read-only — the
    exact key `scoringEngine.js`'s `EVALUATORS` map is keyed by.
- **"Alert thresholds" interpreted as `PipelineStage.maxDays`/`slaAlertDays`** (the
  only genuine numeric, job-consumed thresholds in this app) plus `AlertRule`'s own
  editable metadata — **not** a rewire of the two literal hardcoded numbers inside
  `firstContactSla.js` ("1 working day") and `unownedLeadCheck.js` ("4 hours"), which
  aren't read from any config today. Confirmed out of scope: would need new schema
  fields and job rewiring, real scope beyond "expose existing config for editing."
- **Confirmed out of scope, not built**: `CountryProcess.steps` array sub-editor
  (deferred — meaningfully more UI work than every other field here); create/delete
  for any of the 5 models (matches the existing `CommTemplate`/`CommissionRate`
  update-only precedent; the identity-field risk above makes create/delete riskier
  than update).
- New admin read endpoints (`GET /api/config/admin/*`, `canEditConfig`-gated, full
  rows including inactive/pending — distinct from the existing narrow `.select()` +
  `active: true` app-consumption endpoints, which are unchanged) plus
  `PATCH /api/config/{pipeline-stages,country-processes,document-requirements,
  scoring-factors,alert-rules}/:id`.
- Frontend: new `ConfigurationManagement.jsx` (`canEditConfig`-gated route + nav
  entry), one section per model with inline-editable cells for the whitelisted
  fields only, plus a link to the already-built `/communication-templates` page for
  the 6th bullet rather than duplicating it.
- **Live-verified** against the real seeded config, not just code review: 403/200
  route gating; a `requiredFieldsToExit` edit with an unrecognized key rejected 400;
  a valid edit immediately changed `stageGate.js`'s live exit-readiness result on a
  real lead; a `maxDays` edit immediately changed `stuckStageCheck.js`'s real sweep
  output; a `ScoringFactor.points` edit immediately changed `scoringEngine.js`'s
  `computeLeadScore` output; `AlertRule` list + update round-trip. Every edit was
  reverted to its original value afterward. One side effect caught and fixed during
  verification: temporarily lowering `PipelineStage.maxDays` to test the sweep
  correctly raised real `ALT-05` alerts (via the existing idempotent `raiseAlert`) —
  re-running the sweep after reverting the config let the existing
  `autoResolveStale` reconciliation close the one spurious alert on its own; the
  other alerts it left open were independently confirmed to be genuine, pre-existing
  stuck leads under the true thresholds, unrelated to this test.

## 2026-08-03 — Exports (Chunk 29)
- No schema changes. New `server/utils/exportFile.js` — one shared `toCSV`/`toExcel`/
  `sendExport` formatter (reuses `papaparse`/`xlsx`, already server dependencies for
  CSV/Excel *import*; no new dependency) so file-generation logic isn't duplicated
  across the 4 export types. `columns` is an ordered `[{key,label}]` list shared by
  both formats so they can't drift on naming/order.
- New `server/controllers/exportController.js` — `exportLeads` (mirrors
  `leadController.listLeads`'s own filter logic: `status`/`assignedTo`/`followUp`/
  `unattended`, plus `from`/`to` on `createdAt`), `exportCounselorPerformance`,
  `exportApplications`, `exportRevenue` (non-payout `Transaction` types only — same
  money-direction split Chunk 28a's `getRevenueBySource` draws, but every `status`
  included, not just realized, so finance can reconcile the full picture).
- **`getCounselorPerformance(from, to)` extracted out of `reportController.js`'s
  `getReportsOverview`** into its own exported helper — the export reuses the exact
  same calculation the "Conversion by Counselor" panel already shows, not a second,
  differently-shaped rollup. Called with no args from `getReportsOverview` itself
  (preserves that endpoint's exact original behavior, which was never date-scoped) and
  with `from`/`to` from the new export route.
- **Whole `/api/exports/*` router is `canSeeAll`-gated** — bulk PII export is at least
  as sensitive as viewing an aggregate dashboard, same convention as Reports/Finance/
  Referral-KPIs/Admin-Dashboard. A design decision, not explicitly specified by the
  blueprint's own thin spec for this chunk (`19_IMPLEMENTATION_CHUNKS.md`'s bullet list
  + `Pages.md` "A6. Reports / Export") — flagged rather than silently assumed.
- **"Consent filtering" interpreted as an optional `consentFilter=marketing` param** on
  the lead export, restricting to `consentMarketing: true` leads when set (for a
  marketing-use export specifically), off by default — every lead already requires
  `consentDataProcessing` to exist at all, so that's not a further filter to apply. A
  documented interpretation, not a silently invented rule.
- Frontend: no dedicated Exports page — "Export" actions added directly to
  `Leads.jsx` (reusing that page's own current `status`/`assignedTo`/`followUp`/
  `unattendedOnly` filter state), `Reports.jsx`'s counselor panel, `Applications.jsx`,
  and `Finance.jsx`, matching `Pages.md`'s own framing and this session's precedent of
  extending existing pages rather than adding a 5th new nav destination.

## 2026-08-03 — Admin BA Dashboard (Chunk 28a)
- No schema changes. `20_BLUEPRINT_ADMIN_DASHBOARD.md`'s own panel-by-panel mapping
  table drove exactly what got built vs. reused vs. explicitly excluded:
  - **Reused, not rebuilt**: Agent/Partner commission breakdown and the Counsellor
    incentive table both consume Chunk 23a's existing `getPayoutSummary`
    (`transactionController.js`) directly, filtered by `payeeType` — no second
    calculation. Applications-by-country/recent-admissions reuse the same
    `OFFER_OR_BEYOND` array Chunk 28 already exported from `stageGate.js`.
  - **New**: `reportController.js#getAdminDashboard` (`leadTrend`, `admissionFunnel`
    via `LeadPipelineOrder` rank thresholds, full `applicationsByCountry`,
    `onHandCases`, `recentAdmissions`) and
    `transactionController.js#getRevenueBySource` (realized revenue — `Paid`/`Received`
    only, not merely `Expected` — grouped by the lead's `acquisitionSource`, payout
    types excluded since those are the opposite money direction `getPayoutSummary`
    already covers).
  - **"On-hand Cases" reuses `stageGate.js`'s real `getExitReadiness` per active lead**
    (doc 20's own text: "derivable from the existing stage gate") rather than a
    re-derived proxy — counts leads currently blocked from advancing. **Real,
    acknowledged performance cost**: this evaluates the full per-lead gate for every
    active lead on each dashboard load — fine at this app's current size, a genuine
    cost at scale. Flagged honestly, not solved here; this chunk is about correctness,
    not perf tuning.
  - **Confirmed NOT buildable, not fabricated**: Counsellor incentive **target
    progress/eligibility flag** — the target metric itself is still `[TBD]`
    (`16_BLUEPRINT_MODULES.md`, `18_BLUEPRINT_BUILD_PLAN.md` U0 Q17/18/20, unresolved).
    No number exists to show progress against, so none is shown — an explicit inline
    note replaces it rather than a fake progress bar.
  - **Confirmed explicitly out of scope, per doc 20's own text**: Team/department
    rollup cards (no team concept exists in this app — "Net new," also excluded by
    `19_IMPLEMENTATION_CHUNKS.md`'s own Chunk 28a note), Student Registration Status
    (doc 20's own text: "needs a decision on what 'registration' means here" — an open
    business question, not guessed), a generic "Point System" module, and the
    reference app's unrelated Stock Management/Timesheet/Leave/Salary/Internal Chat
    modules.
- New `GET /api/reports/admin-dashboard` and `GET /api/transactions/revenue-by-source`,
  both `canSeeAll`-gated (same middleware already applied to their respective routers).
- Frontend: new `AdminBADashboard.jsx`, mirrors `Finance.jsx`'s page shape. Lead Trend
  renders as a compact daily bar list (this app has no charting library;
  `Reports.jsx`'s own `Bar` component is plain CSS, reused here rather than adding a
  new dependency).
- **Follow-up same day, per user feedback**: initially shipped as a separate nav
  item/route (`/admin-dashboard`). User pointed out this meant an admin's actual login
  landing page (`Dashboard.jsx`) still didn't show any of it — same friction
  `Dashboard.jsx` already solved for Counsellors (who land on `CounselorWorkspace`
  directly, not a generic view behind a nav click). Fixed by nesting
  `<AdminBADashboard />` directly inside `Dashboard.jsx`'s existing `canSeeAll` branch
  (below the current stat cards/pipeline/activity/lead-source/counsellor-performance
  content, not replacing it — those panels are still genuinely useful and distinct from
  the BA dashboard's own panels) and retiring the separate route/nav entry. Known,
  accepted minor redundancy: a couple of stats (Conversion Rate, Applications count)
  now appear in both the existing stat cards and the nested BA dashboard — not
  deduplicated, flagged rather than silently left unexplained.

## 2026-08-03 — Expanded KPI Dashboard (Chunk 28)
- No schema changes. Extended the existing `GET /api/reports/overview`
  (`reportController.js`) rather than adding a second endpoint — `16_BLUEPRINT_MODULES.md`
  "KPI dashboard"'s 10 metrics, 4 with an explicit zero-target, one with a >=50% target.
- **Only 2 of the 4 zero-target metrics read from the `Alert` collection** — confirmed
  via `seed/alertRules.js`: `ALT-04` (overdue next action) and `ALT-09` (unowned lead)
  are `mechanism: 'scheduled'` and genuinely persist `Alert` documents
  (`overdueNextActions`/`unassignedLeads` read `Alert.countDocuments({alertCode,
  status:'Open'})`, genuinely reusing what the alert jobs already detected). `ALT-01`
  (duplicate) and `ALT-07` (HRDA pending) are `mechanism: 'synchronous'` and never
  persist an `Alert` at all — `duplicateAlertsOpen`/`hrdaPendingInVisaPrep` read
  directly off `Lead`/`LeadDocument` instead, matching the KPI table's own literal
  `Source` column (`Duplicate_Flag = ALERT`, HRDA required-and-not-Completed) rather
  than a fabricated Alert-collection read that doesn't exist for these two.
- **"Leads in VISA_PREP with HRDA pending"** is read literally as the `VISA_PREP` stage
  specifically — not "VISA_PREP or later" like `ALT-07`'s own broader alert condition —
  a deliberate, noted distinction from the alert rule's scope, matching this KPI
  table's own narrower wording.
- **"Active leads" excludes `ALUMNI` in addition to the blueprint's literal
  `LOST`/`MERGED`/`ENROLLED`** — an alumnus isn't an active prospect; same closed-set
  reasoning `scoreRecalcSweep.js` already uses. A documented deviation from a literal
  reading, not a silent guess either way.
- `server/services/stageGate.js`'s `SUBMITTED_OR_BEYOND`/`OFFER_OR_BEYOND` (previously
  module-private) are now exported and reused directly for `applicationsSubmitted`/
  `offersInHand` — the exact same definitions the `APPLICATION`/`OFFER` pipeline gates
  already use, so this dashboard can never disagree with the gate about what counts as
  "submitted" or "an offer."
- `avgLeadScore` is now honest — Chunk 24 made `Lead.leadScore` real; this metric would
  have been fabricated before that chunk existed.
- New optional `?from=&to=` query params on the same endpoint — scoped only to
  `newLeadsThisWeek` (defaults to the trailing 7 days when omitted, matching this
  metric's own "this week" framing); the four zero-target snapshot counts and
  `activeLeads`/`pctBtlReferral`/`avgLeadScore` stay point-in-time regardless of range,
  matching the blueprint's own "scoreboard" framing (current state, not a historical
  trend). Omitting the params behaves exactly as before — no regression for existing
  `Reports.jsx` callers.
- **Confirmed out of scope, not built**: a weekly automated refresh/snapshot job — the
  blueprint says "weekly refresh" but every other reporting surface in this app
  (Reports, Finance, Referrals KPIs) computes live on request; this chunk's own bullet
  list asks for "date-range filters," not a new snapshot mechanism. Chunk 28a (Admin BA
  Dashboard) — separate chunk, depends on this one, not started here.
- Frontend: `Reports.jsx` gained stat cards for the metrics not already shown, an
  "Operational Discipline" panel for the 4 zero-target counts (red when nonzero, matching
  the blueprint's own target framing), a %BTL/Referral bar against its 50% line, and a
  date-range picker wired to the new `from`/`to` params.

## 2026-08-03 — Test Scores (Chunk 27)
- New `TestScore` model (`server/models/TestScore.js`) —
  `11_BLUEPRINT_DATA_MODEL.md` "TestScore — 20_Test_Scores". `lead` (ref, required),
  `testType` (8-value enum incl. `Other` — the blueprint's own "etc."), `overall`/
  `listening`/`reading`/`writing`/`speaking` (section scores, all nullable — only the
  4-section breakdown applies to IELTS/TOEFL/PTE/Duolingo-shaped tests, harmlessly
  unused for GRE/GMAT/SAT), `testDate`/`validUntil` (freely editable dates — **not**
  auto-computed from a hardcoded "N years after test date" rule, since real validity
  varies too much by test type to hardcode honestly), `trfRef`, `status` (6-value enum:
  `Planned`/`Booked`/`Appeared`/`Valid`/`Expired`/`Retake Needed`), `notes`, `deletedAt`
  (soft-delete, no delete route, matching every other model's convention).
- **`Expired` is sweep-derived, not meant to be hand-set** —
  `18_BLUEPRINT_BUILD_PLAN.md`'s own explicit instruction ("a score valid at shortlist
  can expire before the visa is filed and nobody will remember to update it"). New
  `server/jobs/testScoreExpirySweep.js` (`TESTSCORE-SWEEP`, daily, same off-peak
  cadence as Chunk 24's `SCORE-SWEEP`), registered in the existing `server/jobs/
  scheduler.js` `JOBS` registry — no second scheduler. Idempotent find-and-update,
  reports `{ expired: <count> }`.
- New `server/controllers/testScoreController.js` — same per-counsellor scoping shape
  as `applicationController.js`/`referralController.js` (`canSeeAll` sees all, a
  counsellor sees test scores for a lead they own, resolved via their own assigned-lead
  ids since `TestScore` has no direct owner field). Every create/update writes an
  `ActivityLog` entry (`entityType: 'TestScore'`, `activityType: 'Note'` — no dedicated
  taxonomy exists in the blueprint's `Activity_Type` enum for this either, same honest
  catch-all Chunk 22/23/25 used).
- **"Application-readiness integration" confirmed advisory-only with the user this
  session** — no per-university/country minimum-score data exists anywhere in the
  blueprint to check a number against (confirmed via search), so the only honest check
  is presence/validity: does the lead have ≥1 `TestScore` with `status: 'Valid'`.
  `server/services/admissionChecklist.js`'s `getAdmissionChecklist` gains a
  `testScoreReady` boolean alongside the existing `docsPending`/`hrdaPending`/
  `apostillePending` fields — additive, `canAdvance` (still driven solely by
  `stageGate.js`'s `getExitReadiness`) is untouched by this.
  `applicationController.createApplication` (Chunk 22) returns a `testScoreWarning`
  flag in its `201` response when the lead has no `Valid` score at creation time —
  never a rejection, since some courses/countries genuinely need no English test and
  there's no data here to know which.
- **Confirmed out of scope, not built**: any per-university/country minimum-score
  matrix or numeric threshold gate — inventing values would be fabricating
  requirements, the exact thing this project has avoided everywhere else (Reports, old
  Settings page, Chunk 19's dropped lead-score indicator). Hard-blocking `Application`
  creation on a missing/expired score — confirmed advisory-only with the user.
- Frontend: new "Test Scores" section on `LeadDetail.jsx` (list + add form), a
  `testScoreReady` indicator on the existing Admission Checklist section (informational
  only, the Can-Advance banner is unchanged).

## 2026-08-03 — Referral Module (Chunk 25)
- New `Referral` model (`server/models/Referral.js`) — `16_BLUEPRINT_MODULES.md`
  "Referral module" / `11_BLUEPRINT_DATA_MODEL.md` "Referral — 18_Referral_Module".
  `referrerLead` (ref, nullable) / `referrerMobile` — exactly one required, enforced by
  a schema-level `pre('validate')` hook (mirrors the blueprint's own intake rule: "require
  Referrer_Lead_ID or the referrer's mobile"). `referrerName`/`referrerStatus`
  denormalized from `referrerLead` at creation (blank/manual when only `referrerMobile`
  is given — an untracked referrer, e.g. an alumni with no `Lead` record). `newLead`
  (ref, required), `referredAt`, `askMoment` (5-value enum matching the blueprint's own
  list), `recognitionType` (5-value enum, "Fee credit (ethical)" kept verbatim per the
  blueprint's own note that the qualifier flags real regulatory/reputational risk),
  `recognitionStatus` (`Pending`/`Completed` — **the blueprint gives no enum values for
  this field**; a plain binary is the honest minimum, an interpretation flagged here,
  not invented detail beyond what's needed). `notes`, `deletedAt` (soft-delete, no
  delete route, matching every other model's convention).
- **`Converted` is deliberately not a stored field** — `referralController.js`'s
  `withConverted()` derives it at read time from `newLead.status === 'ENROLLED'`, same
  architecture decision as Chunk 17's `canAdvance` (computed from `stageGate.js`'s
  `getExitReadiness`, never a parallel formula): a referral's conversion has exactly one
  real source of truth, and a stored duplicate would risk drifting from it silently.
- **Intake rule enforced in `leadController.createLead`**: when `acquisitionSource ===
  'Referral'`, the request is rejected (400) unless `referrerLeadId` or
  `referrerMobile` is supplied — checked before the duplicate check or creation even
  starts, same fail-fast shape as consent enforcement. On success, a `Referral` row is
  created and `Lead.sourceDetail` is stamped `"Referred by {name}"` when it wasn't
  already provided — "link it back via Source_Detail" per the blueprint's own text.
  Scoped to manual intake only (`createLeadSchema` gains optional `referrerLeadId`/
  `referrerMobile`) — `acquisitionSource` is only ever meaningfully captured at manual
  intake today (confirmed during Chunk 24), so this is the one channel where the rule
  is actually enforceable.
- New `server/controllers/referralController.js` — same per-counsellor scoping shape as
  `applicationController.js`'s `scopeToRole` (`canSeeAll` sees all; a counsellor sees
  referrals touching a lead they own, resolved via their own assigned-lead ids first,
  since `Referral` has no direct owner field of its own). New `GET /api/referrals/kpis`
  (`canSeeAll`-gated, same convention as Reports/Alerts/Finance): `pctFromReferral`,
  `conversionRate`, raw counts. No date-range filtering — matches
  `reportController.js`'s own current scope; that's explicitly Chunk 28's bullet.
- **Confirmed out of scope, not built**: any real payout mechanism for `recognitionType:
  'Fee credit (ethical)'` — tracked as a status label only, no `Transaction`
  integration; actual payout policy is the same class of open business question as
  Chunk 23a's placeholder commission rates, not decided here. Automated ask-moment
  reminders (e.g. nudging a counsellor to ask for a referral right after an offer) —
  not part of this chunk's own bullet list, would need a new alert rule (Chunk 20
  territory).
- Frontend: new `Referrals.jsx` (KPI summary strip, canSeeAll-only, above a role-scoped
  list — mirrors `Finance.jsx`'s shape), `ReferralStatusBadge.jsx`, a required
  "Referrer" control on `LeadNew.jsx` shown only when Source is Referral, and a small
  "Referred by X" note on `LeadDetail.jsx` when the open lead was itself referred.

## 2026-08-03 — Lead Scoring (Chunk 24)
- `Lead` gains `scoreBreakdown` (Mixed array — the stored per-factor explanation),
  `scoreBand` (`High`/`Medium`/`Low`), `scoreUpdatedAt` (Date). `leadScore` (existed
  since Chunk 2, dead until now — nothing computed it, dropped from the Counselor
  Workspace UI per Chunk 19's own note rather than show a fabricated `0`) and `priority`
  (existed since Chunk 2) are unchanged.
- New `server/services/scoringEngine.js` — the one centralized implementation
  (`computeLeadScore`/`recalculateAndSaveLeadScore`), evaluating every active
  `ScoringFactor` row (16 seeded alongside Chunk 3, unused until now) against real
  `Lead`/`ActivityLog`/`LeadDocument` data. Point *values* stay database-backed
  (editable via `ScoringFactor.points` without a deploy); condition *logic* is
  necessarily code, same split `stageGate.js`'s `FIELD_CHECKS` already uses between
  `PipelineStage` config and its own evaluators. Positive factors cap at 100 before
  penalties apply (the blueprint's own note), penalties floor the total at 0.
- **Two blueprint ambiguities resolved by explicit, documented approximation** (see
  `scoringEngine.js`'s own comments): (1) "Digital form complete" (8pts) vs. "Digital
  partial/Other" (4pts) has no separate form-completeness signal from the already
  distinct Profile Completeness factor — read as Digital-sourced AND all 4 profile
  fields filled vs. not; `PhoneIn`/`IEPL_Transfer`/blank `acquisitionSource` score 0
  rather than being guessed into a tier the blueprint's own table never assigns them.
  (2) "WhatsApp reply only" / "parent meeting" have no inbound-reply or
  meeting-attendee-type signal anywhere in this app — approximated as "any `WhatsApp`
  activity logged" / "`parentMobile` filled".
- **Real, pre-existing gap surfaced, not fabricated**: the "Call > 10 min done"
  engagement tier can never fire today — `createFollowUp` (`leadController.js`) has no
  UI field or schema support for call duration, so `ActivityLog.durationMinutes` is
  never written for a `Call` entry. The evaluator is written correctly against the data
  model Chunk 12 already added and will work the moment duration capture exists;
  building that capture UI was not part of this chunk's approved scope.
- **Advisory-only priority, confirmed with the user this session**: `scoreBand` is
  never written to `Lead.priority`. The Score Explanation UI shows the suggested band
  next to the current (manually-set) priority with an explicit "Apply" action — matches
  this app's "manual override always wins" convention (Chunk 15's HRDA/Apostille toggle
  beating auto-derivation), rather than silently reverting a counsellor's deliberate
  priority call on the next event.
- Recalculation wired at the blueprint's own 4 named triggers, fire-and-forget
  (`.catch(console.error)`, same convention as `notifyCounselor` — a scoring failure
  must never break the actual mutation): intake (`leadController.createLead`), stage
  change / any profile-field edit (`leadController.updateLead`), activity
  (`leadController.createFollowUp`), document upload and status change
  (`leadDocumentController.uploadLeadDocument`/`updateLeadDocument`).
- New `server/jobs/scoreRecalcSweep.js` (`SCORE-SWEEP`, daily, `0 3 * * *` — off-peak
  from the existing 2am alert jobs), registered in the existing `server/jobs/
  scheduler.js` `JOBS` registry (Chunk 20's scheduler infra, not a second one) — the
  only way the time-based inactivity penalty and intake-urgency window can decay
  without a live event. Reports `{ recalculated, changed }`, same "count what actually
  moved, not every lead touched" discipline Chunk 20's `raiseAlert` fix established.
- New `GET /api/config/scoring-factors`, same pattern as the existing
  `pipeline-stages`/`country-processes`/`document-requirements` config reads.
- Frontend: new `ScoreExplanation` component (total score, band badge, per-factor
  breakdown table including zero-scored factors, advisory priority row with Apply) on a
  new Lead Detail "Score" section — the first-ever priority edit control in this app
  (`updateLead`'s existing `priority` field acceptance, previously reachable only at
  creation).

## 2026-08-03 — Fees and Revenue (Chunk 23)
- New `Transaction` model (`server/models/Transaction.js`) — `16_BLUEPRINT_MODULES.md`
  "Fees & revenue" / `11_BLUEPRINT_DATA_MODEL.md` "Transaction — 16_Fees_Revenue".
  Cash-flow *timing* visibility only, explicitly not an accounting-software replacement
  per the blueprint's own framing. Fields: `lead` (ref), `txnType` (6-value enum:
  `Advisory_Fee`/`Service_Fee`/`Expected_Commission`/`Commission_Received`/`Refund`/
  `Other`), `description`, `amountINR`, `currency`, `status` (7-value enum:
  `Pending`/`Partial`/`Paid`/`Waived`/`Expected`/`Received`/`Cancelled`), `dueDate`,
  `paidDate`, `paymentMode`, `invoiceRef`, `country`, `university`,
  `expectedCommissionINR`/`commissionStatus`/`commissionReceivedDate` (kept as their own
  fields exactly as the blueprint's sheet lists them, despite visible overlap with
  `amountINR`/`status`/`paidDate` for a commission-type row — preserved, not silently
  resolved), `owner` (ref `Counselor`, set from the creator), `notes`, `deletedAt`
  (soft-delete field, unused by any route — no delete route exists, matching this
  chunk's own "never silently deleted" acceptance bar: `Cancelled`/`Waived` are already
  status values).
- **Deliberately excluded** (Chunk 23a's job, blocked on real commission rates from the
  business — `18_BLUEPRINT_BUILD_PLAN.md` U0 Q17/Q18/Q20): `Payee_Type`/`Payee_ID`
  fields and the 3 `*_Commission_Payable` `Txn_Type` values (Agent/Partner commission,
  Counsellor incentive — money paid *out*, the opposite direction from everything this
  chunk tracks), `CommissionRate` config, and the payable→approved→paid approval
  workflow.
- New `server/controllers/transactionController.js` — CRUD plus
  `GET /api/transactions/summary` (the "cash-flow reporting" bullet): total expected
  (sum where `status` in `Pending`/`Partial`/`Expected`) vs. total received (sum where
  `status` in `Paid`/`Received`), broken down per `txnType` — surfaces the blueprint's
  own "timing gap" framing (advisory fees collected early vs. commission realised
  post-enrolment) generically rather than a bespoke metric. Every create/update writes
  an `ActivityLog` entry (`entityType: 'Transaction'`, `activityType: 'Note'` — no
  dedicated Transaction taxonomy exists in the blueprint's `Activity_Type` enum, same
  honest catch-all Chunk 22 used for `Application`).
- **Whole module is `canSeeAll`-gated — including create, not just view** (`routes/
  transactions.js`, `requireAuth(['employee']), requirePermission('canSeeAll')`, same
  pattern as `routes/reports.js`/`routes/alerts.js`). Confirmed directly with the user
  this session rather than assumed: a counsellor who physically collects a fee reports
  it to a canSeeAll role (Owner/Board, Head of Sales Center, Digital_TTL) to log, rather
  than logging it themselves. No dedicated financial permission flag exists anywhere in
  the blueprint's 6-flag model (Chunk 13) — reusing `canSeeAll` matches
  `18_BLUEPRINT_BUILD_PLAN.md` U17b's own text ("scoped to a role that can see
  financials (`Can_See_All`, matching existing convention)").
- Frontend: new `Finance.jsx` (org-wide list + summary strip, mirrors `Alerts.jsx`),
  `TransactionStatusBadge.jsx`, `TransactionFormModal.jsx` (shared create/edit form
  between `Finance.jsx` and `LeadDetail.jsx`'s new canSeeAll-only "Financial" section),
  new `/finance` nav entry (`Layout.jsx`, `requires: 'canSeeAll'`, same array/filter
  pattern as Reports/Alerts).

## 2026-08-03 — Expanded University Applications (Chunk 22)
- `Application.status` enum replaced outright: the old 5-value enum
  (`in_progress`/`submitted`/`offer_received`/`enrolled`/`rejected`) is now the
  blueprint's full 11-value workflow (`16_BLUEPRINT_MODULES.md` "University
  applications"): `not_started`, `draft`, `submitted`, `under_review`,
  `offer_conditional`, `offer_unconditional`, `accepted`, `deposit_paid`,
  `cas_i20_coe_issued`, `rejected`, `withdrawn`. Default changed from `in_progress` to
  `draft` (`not_started` describes the absence of a row, same meaning as before).
- Added the blueprint's own field list (`11_BLUEPRINT_DATA_MODEL.md`
  "Application — 15_University_Applications"): `applicationRef`, `offerType`
  (`Conditional`/`Unconditional`), `offerDate`, `offerDeadline`, `depositPaid`,
  `depositAmount`, `depositDate`, `casI20CoeRef`, `casI20CoeDate`.
- New `isChosen` (Boolean, default false) — the field the blueprint explicitly calls
  out as missing from its own source sheet ("The blueprint refers to [the chosen
  application] repeatedly but no `Is_Chosen` column exists... A proper boolean... is
  needed for `ACCEPT_DEPOSIT` to be gate-enforceable"). `applicationController.
  updateApplication` unsets `isChosen` on every sibling application for the same lead
  before setting it on the target, so at most one chosen application ever exists per
  lead — enforced server-side, not left as a UI convention.
- **`stageGate.js`'s `ACCEPT_DEPOSIT` gate fixed to read from a real `Application`
  record.** `depositProof` was previously in the synchronous `FIELD_CHECKS` map,
  reading `lead.depositDate` — a field nothing in the app ever wrote to, so the gate
  was effectively unenforceable in practice. Moved to `ASYNC_FIELD_CHECKS`, now
  `Application.exists({ lead, isChosen: true, depositPaid: true })` — the actual
  "deposit on the chosen application" rule `16_BLUEPRINT_MODULES.md` specifies.
  `submittedApplication`/`offerOnFile` (already correct, Chunk 9) had their status
  lists extended to match the new 11-value enum's "submitted or beyond" / "offer or
  beyond" ranges.
- New `server/scripts/migrateApplicationStatuses.js` (dry-run default, `--apply` to
  write, `--rollback <backup-file>` to revert) — same pattern as
  `migrateLeadStatuses.js`/`migrateEmployeeRoles.js`. Mapping: `in_progress → draft`,
  `submitted → submitted`, `offer_received → offer_unconditional` (old data can't
  distinguish conditional/unconditional — a documented assumption, not a silent guess),
  `enrolled → cas_i20_coe_issued` (closest terminal-ish state; "Enrolled" is a `Lead`
  pipeline stage, not an `Application` status, under the blueprint's own model),
  `rejected → rejected`.
- **Confirmed out of scope, not built**: an `Offer_Deadline` alert rule — the
  blueprint's own text proposes this as a future eleventh alert rule (`ALT-11`), not
  part of this chunk's bullet list in `19_IMPLEMENTATION_CHUNKS.md`. Auto-filling
  `Lead.enrolledUniversity` from the chosen application at `ENROLLED` — described as
  intended behavior in the blueprint but not one of this chunk's own listed bullets;
  doing it silently would mean deciding an unstated overwrite-vs-respect rule for a
  manually-set value. A delete/withdraw route for `Application` — not requested; the
  existing unused `deletedAt` soft-delete field is unchanged, no new route added.
- Frontend: `ApplicationStatusBadge.jsx` gained 11-value label/color maps;
  `ApplicationDetail.jsx` gained inputs for every new field plus an "Is chosen
  application" toggle; `LeadDetail.jsx`'s `primaryApplication` placeholder
  (`applications[0]`) replaced with `applications.find(a => a.isChosen) ||
  applications[0]` (falls back gracefully for applications created before this chunk).

## 2026-08-01 — Escalation Matrix (U14) + Notifications (Chunk 21, in-app + email)
- `Alert` gained `escalationLevel` (Number, default 0), `escalatedTo` (role string,
  nullable), `escalatedAt` (Date, nullable) — additive, existing fields unchanged.
- New `EscalationRule` (`server/models/config/EscalationRule.js`) — the 8-row Escalation
  Matrix config (`Context/15_BLUEPRINT_ALERTS_ROLES.md` lines 60-81), same
  `decisionStatus: 'confirmed'|'pending'` pattern as `AlertRule`. Only 4 rows
  (ESC-01..04) have a real `alertCode` to escalate from; ESC-05..08 (student complaint,
  visa refusal, commission dispute, partner ownership dispute) are seeded
  `decisionStatus: 'pending'` with a `decisionNote` explaining what's missing — no
  detector model exists anywhere in the app for those four. Seeded via
  `server/scripts/seedConfig.js` alongside the other config sets.
- New `Notification` (`server/models/Notification.js`) — `recipient`, `type`
  (`Assignment`/`Escalation`), `title`, `body`, `entityType`/`entityId`, `channel`
  (`in_app`/`email`, channels actually attempted), `emailStatus`, `emailError`,
  `readAt`.
- New `server/config/mailer.js` (nodemailer/SMTP) — mirrors `config/cloudinary.js`'s
  `isXConfigured()` guard exactly; server boots fine with no SMTP env vars set, email
  sends just no-op/log until configured.
- New `server/services/notificationService.js` (`notifyCounselor`/`notifyRole`) — the
  one centralized dispatch point, wired into lead assignment (create/update/bulk
  reassign in `leadController.js`/`counselorController.js`) and escalation
  (`server/jobs/escalationSweep.js`, new `ESC-SWEEP` cron job at the same 15-min cadence
  as `ALT-09`; and a synchronous hook in `duplicateEngine.js#checkAndLogDuplicate` for
  ESC-04/`ALT-01`, since a hard-duplicate block never persists an `Alert` row to sweep).
- New `GET /api/notifications`, `PATCH /api/notifications/:id/read`,
  `PATCH /api/notifications/read-all` — personal to every employee, `requireAuth` only,
  no permission gate (unlike Alerts' `canSeeAll` gate).
- **Not built**: "template-driven service messages" (Chunk 21's own phrase) — no spec
  detail anywhere in the blueprint and depends on Chunk 26 (Communication Templates),
  which doesn't exist yet. SMS/WhatsApp channels also out of scope — those stay with
  Exotel (Chunk 36).

## 2026-08-01 — Dashboard redesign (Admin/Counsellor/Student), ad hoc design request
- `GET /api/reports/overview` gained `byAcquisitionSource` (grouped by `Lead.acquisitionSource`,
  alongside the pre-existing `bySource` grouped by the unrelated `source` pathway field) —
  feeds the Admin dashboard's new Lead Source Breakdown panel. No new route.
- New `GET /api/students/me/dashboard` (`server/controllers/studentController.js`,
  `server/routes/students.js`, `requireAuth(['student'])`) — the first route a student
  JWT can use to see their own lead's status. Returns `{hasLead:false}` if
  `Student.lead` isn't set yet (one-time link at registration, not kept in sync on
  merge — a known gap, not fixed here). Otherwise returns a plain-language
  `stageBadge`, a 6-milestone `progressSteps` derived from the existing
  `LeadPipelineOrder`, and `pendingItems` mapped straight from
  `admissionChecklist.js`'s `blockingReasons` — same gate evaluation as everywhere
  else, no parallel "what's missing" logic.

## 2026-08-01 — Alerts and SLA Engine (Chunk 20)
- New dependency: `node-cron` — this app had zero scheduling infrastructure until now;
  an in-process scheduler matches the 15-min/hourly/daily cadences involved, no
  Redis-backed queue needed at this scale.
- New `Alert` model (fired instances, distinct from the pre-existing `AlertRule`
  config): `alertCode`, `entityType`/`entityId`, `severity` (snapshotted from
  `AlertRule` at fire time, same "stays readable if config changes" reasoning as
  `ActivityLog.stageAtTime`), `message`, `status` (`Open`/`Resolved`),
  `resolvedAt`/`resolvedBy` (`resolvedBy: null` = auto-resolved by a sweep, set = a
  person clicked Resolve).
- New `server/utils/workingDays.js` — Monday–Saturday (Q10, resolved 2026-07-31), no
  public-holiday calendar for v1.
- New `server/jobs/` — five files, one per scheduled-sweep alert rule (ALT-01/02/07/08/10
  are synchronous and already enforced elsewhere — duplicate blocking, HRDA/Apostille
  gates, Lost-reason enforcement — and never needed a persisted `Alert`):
  - `unownedLeadCheck` (ALT-09, Critical, every 15 min — Q11) — unowned 4h+
  - `firstContactSla` (ALT-03, High, hourly) — `NEW` uncontacted past 1 working day
    (Q12: `ALT-03`'s working-day rule governs over `TPL-01`'s literal 24h reading);
    "contacted" reuses the exact zero-`FollowUp` definition the Counselor Workspace's
    `unattended` flag already uses
  - `overdueNextAction` (ALT-04, High, daily)
  - `stuckStageCheck` (ALT-05, Medium, daily) — `daysInStage >= PipelineStage.maxDays`,
    a field that's existed since Chunk 3 with nothing consuming it until now
  - `missingDocsCheck` (ALT-06, Medium, daily) — `daysInStage >= PipelineStage.slaAlertDays`
    (same story — unused since Chunk 3) AND Chunk 18's `checkMandatoryDocuments` (now
    exported) still reports failures, reusing the exact function the real stage gate
    calls rather than a second definition of "missing"
  - Every job is idempotent (find-or-create the `Open` alert, never duplicate) and
    self-resolving (auto-closes any `Open` alert whose entity is no longer in the
    newly-computed flagged set — "resolving the underlying condition closes the alert
    on the next sweep")
- New `server/jobs/scheduler.js`, wired into `index.js` after `connectDB()`. Each job is
  also directly callable via the new `canSeeAll`-gated `POST /api/alerts/run-jobs`
  (optional `{code}` for a single job) — the exact same code path the cron trigger
  itself uses, for ops (force a sweep) and verification.
- New `GET /api/alerts` (severity/status filterable) and `PATCH /api/alerts/:id/resolve`,
  gated `canSeeAll` — same convention as Reports, since this is org-wide visibility, not
  a per-lead concern any counsellor owns.
- Duty Counsellor (Q16): resolved as a rotating roster among `Counsellor`/
  `Counsellor_BTL` staff — this chunk raises `ALT-09` correctly; the roster/rotation
  mechanism itself is a future UI concern, not blocking this chunk's own scope.
- **Render hosting tier deliberately left unresolved** — building and locally testing
  the job logic doesn't depend on it; the free tier's inactivity spin-down only matters
  once this is actually deployed (Chunk 37/39's job, flagged for that point, not solved
  here).
- **Confirmed out of scope, not built**: the Escalation Matrix (`U14` in
  `18_BLUEPRINT_BUILD_PLAN.md` — 8 triggers with first-owner/window/escalate-to/
  final-owner) is a separate follow-on chunk in the doc's own numbering, not part of
  this chunk's bullet list.
- Frontend: new Alerts page (severity badges, status filter, per-alert Resolve action,
  a manual "Run Sweep Now" button) + nav item with an open-alert-count badge via
  `CountsContext`, `canSeeAll`-gated throughout.
- **Real bug found and fixed during verification**: the first version of `raiseAlert`
  returned the same value whether it created a new `Alert` or found an already-open
  one, so every job's `raised` counter counted "still flagged this sweep" rather than
  "genuinely new this sweep" — a re-run reported `raised: 1` for an alert that had
  actually been open since the previous sweep, even though (confirmed by direct query)
  no duplicate document was ever created — the idempotency guarantee itself held, only
  the reporting was wrong. Fixed by having `raiseAlert` return `{ alert, created }` and
  having every job count only `created` toward `raised`. Verified live: an already-open
  `ALT-09` alert now correctly reports `raised: 0` on a second sweep, and `resolved: 1`
  only once the lead was actually assigned.

## 2026-07-31 — Document-Aware Gates (Chunk 18)
- No schema changes. `stageGate.js`'s `checkRequiredDocs` upgraded from a count-only
  proxy to a real per-document check (new `checkMandatoryDocuments`): wherever
  `DocumentRequirement` has `mandatory: 'Yes'` rows for the exiting stage (`DOCS_COLLECT`
  and `VISA_PREP` today, plus `APPLICATION`/`VISA_FILED` for the countries with
  country-specific mandatory docs there), each such requirement must have a matching
  `LeadDocument` at `status: 'Verified'` or `'Waived'` — not just "some file exists,"
  the old proxy's honest limitation. **Deliberately hybrid, not a wholesale
  replacement**: `OFFER`/`ACCEPT_DEPOSIT`/`VISA_RESULT`/`PRE_DEPARTURE`/`ENROLLED` have
  zero `DocumentRequirement` rows in the blueprint's own document master, so
  `checkMandatoryDocuments` returns `null` (no coverage) for those and the gate falls
  back to the original count-against-`requiredDocsToExit` proxy unchanged — upgrading
  precision only where Chunk 16's data actually supports it, never silently weakening a
  stage that has no fine-grained rows to check against.
- `checkAttestations` scoped to `documentRequirement != null` — an ad hoc upload with
  its HRDA/Apostille dropdown manually set to `Completed` (no real requirement behind
  it) can no longer satisfy the VISA_PREP attestation gate; only a tracked requirement
  instance counts.
- **HRDA-before-Apostille ordering enforced** (`14_BLUEPRINT_COUNTRY_DOCUMENTS.md`:
  "HRDA... comes before Apostille") — `leadDocumentController.updateLeadDocument`
  rejects (400) setting `apostilleStatus: 'Completed'` while the document's `hrdaStatus`
  would still be `'Pending'` after the same request (both can be completed in one call;
  the rule blocks the *order*, not simultaneity).
- **Confirmed already satisfied, no new work needed**: "Approved waiver behavior" (Q15,
  built in Chunk 16 — `Waived` already satisfies `checkMandatoryDocuments` above) and
  "Actionable gate-failure lists" (the `{type: 'document', item, status}` shape these
  new failures use is the same one `LeadDetail.jsx`'s existing click-to-Attachments
  handler already recognizes — no frontend change required for this chunk).
- Acceptance bar ("Visa-stage advancement is impossible with unresolved mandatory
  requirements") is met at the stage with the most real document coverage:
  `VISA_PREP`→`VISA_FILED` now genuinely blocks on unresolved mandatory documents and
  incomplete attestations, not just a document count.

## 2026-07-31 — Admission Checklist (Chunk 17)
- No schema changes. New `server/services/admissionChecklist.js` — `getAdmissionChecklist(lead)`,
  **derived at read time, not stored** (Shardul's decision A, resolved 2026-07-31): looks
  up the lead's `CountryProcess`, marks each step Complete/In Progress/Not Started (via
  `LeadPipelineOrder` vs. the lead's current status), computes `docsPending` from
  `LeadDocument` rows with `documentRequirement` set (Chunk 16) and not
  `Verified`/`Waived`/`NotRequired`, and `hrdaPending`/`apostillePending` from the lead's
  own flags plus whether any relevant document's attestation is still `Pending`.
  **`canAdvance` is set directly from `stageGate.js`'s existing `getExitReadiness(lead).ready`
  — never a parallel formula** — the only way to structurally guarantee this chunk's own
  acceptance bar ("checklist and gate must never disagree"): a second implementation of
  the same rule could always drift the moment the gate's own logic changes and this copy
  doesn't; calling the one gate function makes disagreement impossible by construction.
- New `GET /api/leads/:id/checklist`, scoped identically to `getLead`.
- **Confirmed out of scope, not built** (verified against the blueprint docs before
  starting, not assumed): the spec's "Student read-only view if approved" — no such
  approval exists anywhere. `18_BLUEPRINT_BUILD_PLAN.md`'s actual U10 spec never
  mentions a student view at all, and `Pages.md` explicitly tags this exact feature
  `[OPEN — needs scoping]`. Building it now would have meant silently deciding an open
  business question (read-only vs. student document upload) rather than leaving it
  correctly unresolved.
- Frontend: `LeadDetail.jsx`'s `CountryProcessSection` (Chunk 15) retitled "Admission
  Checklist" and extended — each step now shows a real Complete/In Progress/Not Started
  badge (previously just bold-highlighted the current stage), plus pending-document
  count, HRDA/Apostille progress, and a Can-Advance banner with the specific blocking
  reasons when not ready (same failure shape `getExitReadiness` already returns
  elsewhere in this page). Refetched after every mutation that could change it (status
  change, requirement-field save, reassignment, document upload/verify/reject/waive).

## 2026-07-31 — Per-Lead Student Documents (Chunk 16)
- `LeadDocument` gained: `documentRequirement` (ref `DocumentRequirement`, nullable —
  null means an ad hoc upload not tied to any checklist item, preserving the pre-existing
  freeform flow exactly); `status` (new lifecycle enum `Pending`/`Received`/`Verified`/
  `Rejected`/`Waived`/`NotRequired`, independent of the pre-existing `apostilleStatus`/
  `hrdaStatus` attestation fields, which are unchanged per explicit user decision — no
  expansion to the blueprint's 5-value attestation enum in this chunk); `verifiedBy`/
  `verifiedAt`; `rejectionReason`; `waivedBy`/`waivedAt`. `fileUrl`/`fileKey` are no
  longer `required` (a just-generated `Pending` requirement instance has no file yet);
  `uploadedBy` likewise no longer `required` for the same reason.
- New `server/services/leadDocumentEngine.js` — `syncDocumentRequirements(lead)`
  generates `Pending` requirement-instance rows from `DocumentRequirement` (general +
  the lead's target country) and marks now-irrelevant country-specific rows
  `NotRequired`, **never** touching `Verified`/`Waived` ones. This is the country-change
  reconciliation Chunk 15 explicitly deferred — there was nothing to reconcile against
  until `LeadDocument` gained the `documentRequirement` link built here. Wired into the
  same `createLead`/`updateLead` trigger points Chunk 15's HRDA/Apostille derivation
  already uses.
- **Shardul's decision C implemented** (resolved during Chunk 15 planning, actually
  built here): `DOC-GEN-02`/`DOC-GEN-03`'s `Country-dep` HRDA/Apostille values now
  resolve dynamically per lead from the lead's own `hrdaRequired`/`apostilleRequired`
  flags, rather than being an unresolved marker. This let 5 duplicate document-code rows
  be retired from `server/seed/documentRequirements.js` — `DOC-DE-03`/`DOC-DE-04`,
  `DOC-AE-02`/`DOC-AE-03`, `DOC-IE-02` — each was the same physical document as
  `DOC-GEN-02` with a country-specific attestation value duplicated onto its own row
  (confirmed against `14_BLUEPRINT_COUNTRY_DOCUMENTS.md`'s own text). Total seeded
  document-requirement count: 29 → 24. `documentRequirements.length` assertion in
  `test/configSeeds.test.js` updated accordingly (a real, expected test change, not a
  regression — the count itself was never a blueprint acceptance criterion, uniqueness
  and completeness of the *remaining* set are still asserted).
- **Gap found and fixed during verification**: `scripts/seedConfig.js`'s upsert runner
  only reports rows no longer present in a seed file as "retained obsolete" — it never
  touches their `active` flag. Simply removing the 5 rows from `documentRequirements.js`
  would have left them `active: true` in the live database, still matched by
  `leadDocumentEngine.js`'s country query, silently recreating the exact duplicate-
  checklist-item problem the merge was meant to fix. Explicitly deactivated all 5 by
  `documentCode` after applying the seed (kept, not deleted, since real `LeadDocument`
  rows from before this chunk may still reference one by `documentRequirement`).
- **Real bug found and fixed during verification**: `syncDocumentRequirements`'s first
  version only find-or-created rows — an already-existing `Country-dep` row (DOC-GEN-02/
  03) was never revisited, so a lead moved from Germany (HRDA+Apostille required) to UK
  (neither) kept showing stale `Pending` HRDA/Apostille on its academic transcripts
  forever. Fixed by re-resolving `hrdaStatus`/`apostilleStatus` against the lead's
  *current* flags on every sync for any existing `Country-dep` row not already
  `Verified`/`Waived` (same protection as the status-lifecycle field). Verified live
  across three consecutive country changes (Germany → UK → Canada) on one lead: general
  docs' attestation correctly tracked each new country, a `Waived` document and a
  `Rejected` general document both stayed untouched through every change, and
  country-specific documents correctly cycled between `Pending` (newly relevant) and
  `NotRequired` (no longer relevant) at each step.
- `leadDocumentController.js`: `uploadLeadDocument` accepts an optional
  `leadDocumentId` — uploading against an existing `Pending` requirement instance fills
  that row in (status → `Received`) instead of creating a duplicate checklist entry; an
  ad hoc upload (no `leadDocumentId`) still creates a fresh, non-requirement-linked row
  exactly as before. `updateLeadDocument`: `status → 'Verified'` stamps
  `verifiedBy`/`verifiedAt`; `status → 'Rejected'` requires `rejectionReason` (validated);
  `status → 'Waived'` is restricted to `canEditConfig` roles (Q15) and stamps
  `waivedBy`/`waivedAt` — all three write a distinguishing `ActivityLog` entry.
- **Confirmed out of scope, not built** (verified against both blueprint docs before
  starting, not assumed): no new student-facing access to `LeadDocument`. Neither
  `11_BLUEPRINT_DATA_MODEL.md` nor `18_BLUEPRINT_BUILD_PLAN.md`'s U9 section calls for
  it, and the shared-brochure `Document` model and confidential `LeadDocument` model
  were already fully separate (different models, different routes, different auth) —
  the chunk's "strict access control" acceptance bar was already met structurally.
  HRDA-before-Apostille *ordering enforcement* also stays out — that's Chunk 18's job
  per `19_IMPLEMENTATION_CHUNKS.md`'s own chunk split (the build-plan doc's U9 acceptance
  text conflates the two chunks, the same kind of cross-doc numbering mismatch already
  noted elsewhere in this changelog for Chunk 9 vs U9).
- Frontend: Lead Detail's Attachments section gained a status badge per document,
  requirement-vs-ad-hoc labeling, verifier/rejection-reason display, and a Waive action
  visible only to `canEditConfig` roles.

## 2026-07-31 — Country Process Engine (Chunk 15)
- No schema changes — `CountryProcess`/`DocumentRequirement` schemas and seed data
  already existed (built ahead of plan alongside Chunk 3). This chunk makes them
  reactive for the first time.
- New `server/services/countryProcessEngine.js` — `resolveCountryProcess(country)`, the
  one centralized place that turns `Lead.targetCountry1` into `hrdaRequired`/
  `apostilleRequired` (`Yes`→true, `No`→false, `Sometimes`→false per Q6's resolution).
  An unsupported or not-yet-`confirmed` country falls back to `false`/`false` with no
  country-specific process at all (Q8) — selection is never blocked.
- Wired into `leadController.createLead` (stamps both flags at creation from whatever
  `targetCountry1` was submitted) and `updateLead` (re-derives both flags whenever
  `targetCountry1` actually changes from the lead's current value — not on every save —
  and writes a `country_process_applied` `ActivityLog` entry recording the old/new
  country and resulting flags). An explicit `hrdaRequired`/`apostilleRequired` in the
  same request always wins over the auto-derivation — the actual mechanism Q6/Q9 asked
  for: a manual per-lead counsellor toggle, now exposed via `updateLeadSchema`.
- New read-only config routes, matching the existing `GET /api/config/pipeline-stages`
  pattern exactly: `GET /api/config/country-processes`, `GET /api/config/document-requirements`.
- `server/seed/countryProcesses.js` — USA and UAE's `decisionStatus` flipped from
  `pending` to `confirmed` now that Q6/Q7 are resolved (decision notes rewritten to
  record the resolution instead of flagging it as open). **Not touched**:
  `server/seed/documentRequirements.js`'s `pending` rows (Often/Conditional/
  Country-dep) — Q9's mechanism (per-lead document toggle) and Shardul's decision C (the
  `DOC-DE-03`/`DOC-DE-04` and `DOC-AE-02`/`DOC-AE-03` merge into one document with two
  attestation states) both require the actual `LeadDocument`↔`DocumentRequirement` link,
  which doesn't exist until Chunk 16 builds it — flipping those flags now without the
  mechanism behind them would be documentation theater, not a real resolution.
- Frontend: Lead Detail gained a "Country Process" section — the resolved ordered steps
  for the lead's target country (current stage highlighted), HRDA/Apostille flags with a
  manual toggle, and an explicit "no country-specific process — general documents only"
  note for an unsupported country.
- **Explicitly deferred to Chunk 16** (per the plan agreed before starting): actual
  `LeadDocument` reconciliation against a country's document list on country change
  (preserve verified, add pending, mark irrelevant `NotRequired`) — `LeadDocument` has
  no link to `DocumentRequirement` yet, so there is nothing to reconcile against until
  that link exists.
- **Real regression caught by the persisted unit suite**: `test/configSeeds.test.js`'s
  `unresolved blueprint rules are explicit` asserted USA/UAE stayed `pending` — flipping
  their `decisionStatus` broke it immediately. Split into two tests: `resolved blueprint
  rules are explicit` (USA/UAE now `confirmed`) and the original `unresolved...` test
  narrowed to what's still genuinely pending (`documentRequirements`'
  Often/Conditional/Country-dep rows, `ALT-09`). Exactly the kind of regression this
  suite exists to catch.

## 2026-07-31 — Counselor Workspace (Chunk 19)
- No schema changes. New `GET /api/leads/workspace` (`leadController.getWorkspace`) —
  every non-terminal (excludes `ENROLLED`/`ALUMNI`/`LOST`/`MERGED`), non-churned lead
  assigned to the caller, deliberately scoped by `assignedTo` directly rather than
  `scopeToRole`/`canSeeAll` — this is a personal "my queue" view even for a `canSeeAll`
  role, not an org-wide one. Each lead gets two computed indicators: `unattended`
  (batched `FollowUp.distinct`, same pattern as the existing `unattended=true` list
  filter) and `gateReadiness` (reuses `stageGate.js`'s existing `getExitReadiness()`
  unchanged, run in parallel across the — personal-queue-sized — result set).
- Frontend: `Dashboard.jsx` now branches — a role with `canOwnLeads` and without
  `canSeeAll` (Counsellor, Counsellor BTL) lands on the new `CounselorWorkspace.jsx`
  instead of the stat-card dashboard; every other role's `/` is unchanged. Panels: Due
  Today / Overdue / Unattended (derived client-side from `nextFollowUpDate` and the new
  `unattended` flag), Recently Assigned (sorted by the existing `ownerAssignedAt`), and a
  full priority-sorted queue with missing-info/blocked-stage icons from `gateReadiness`.
  Quick-log modal reuses the existing `createFollowUp` endpoint unchanged.
- **Deliberately dropped, per explicit user decision**: the spec's "lead-score
  indicator" bullet. `Lead.leadScore` is a dead field today — nothing anywhere computes
  or writes to it (that's Chunk 24, "Lead Scoring," not built) — showing it now would
  mean a fabricated `0` for every lead, the same fake-number problem this project has
  explicitly avoided elsewhere (Reports, the old Settings page).

## 2026-07-31 — Employee Management UI (Chunk 14)
- No schema changes. `updateCounselorSchema` (`server/utils/validators/counselorValidators.js`)
  extended to accept optional `name`/`email`/`phone` on `PATCH /api/counselors/:id` —
  fields already existed on `Counselor`, just weren't editable post-creation. Email
  changes re-check uniqueness first (mirrors `createCounselor`'s existing check) so a
  collision returns a clean 409 instead of a raw Mongo duplicate-key error.
- New `PATCH /api/counselors/:id/reassign-leads` (`{ toCounselorId }`, `canEditConfig`-gated)
  — the reassignment workflow the Chunk 13 deactivation block always needed but never
  had: bulk-moves every one of a counselor's non-terminal leads to another counsellor in
  one call instead of requiring the admin to open each lead individually. Rejects a
  target that's inactive or lacks `canOwnLeads` (an Agent/Partner/Digital_TTL can't be a
  reassignment target — they'd immediately be blocked from acting on the lead by
  `updateLead`'s own `canOwnLeads` gate). Writes one `ActivityLog` entry per lead, same
  convention as `updateLead`'s single-lead reassignment.
- Frontend: **role and permission editing stays a role-preset picker, not per-flag
  overrides** — deliberate, per explicit user decision, consistent with Chunk 13's
  design where flags are strictly derived from role (a per-flag override would require
  changing the pre-save hook to not silently clobber an explicit flag edit, a real
  architecture change not requested here). **Profile editing stays admin-managed only**
  — no self-service "my profile" page for employees, per explicit user decision.
- `Counselors.jsx` gained an Edit action (name/phone/email/role/trainee), capability
  chips derived from the 6 existing permission-flag fields (no new data), and a
  reassign-then-deactivate modal that triggers on the existing 409 from `updateCounselor`.
  `CounselorDetailPanel.jsx` gained the same capability chips next to its role label.

## 2026-07-31 — Permission-Based Employee Model (Chunk 13)
- `Counselor.role` enum replaced outright: the old 4-value flat enum
  (`counselor`/`admin`/`agent`/`partner`) is now the blueprint's full 7-role set
  (`owner_board`/`head_sales_center`/`counsellor`/`counsellor_btl`/`digital_ttl`/
  `agent`/`partner` — `server/utils/rolePermissions.js`, `EMPLOYEE_ROLES`). User-confirmed
  mapping for existing data: `admin` -> `owner_board`, `counselor` -> `counsellor`
  (identical permission shape to `counsellor_btl` — the split is reporting-only, not
  access). `agent`/`partner` unchanged.
- Added 6 boolean permission-flag fields to `Counselor`: `canIntake`, `canOwnLeads`,
  `canChangeStage`, `canMerge`, `canSeeAll`, `canEditConfig` (`11_BLUEPRINT_DATA_MODEL.md`'s
  `12_Users_Roles`). Roles are named presets over these flags (`ROLE_PERMISSION_PRESETS`
  in `rolePermissions.js`, table in `15_BLUEPRINT_ALERTS_ROLES.md`) — a `pre('save')`
  hook on `Counselor` derives and overwrites the flags from the role preset whenever
  `role` is set or changes, so they can never drift out of sync with it. Per-flag
  overrides independent of role are explicitly **not** built here — that's Chunk 14's
  "role and permission editing" screen, not this one.
- JWT claims and `req.user` (`utils/jwt.js`, `middleware/auth.js`) now carry all 6 flags
  alongside the existing `sub`/`role`/`type`/`isTrainee`. New `requirePermission(...flags)`
  middleware alongside the existing `requireRole` (kept only for the rare case a route
  needs a literal role name, not a permission).
- **Every binary `role === 'admin'` / `THIRD_PARTY_ROLES` check in the codebase replaced
  with a flag check** — routes (`counselors`, `duplicates`, `editRequests`,
  `leads/import/*` -> `canEditConfig`; `duplicates` -> `canMerge`; `reports` ->
  `canSeeAll`) and inline controller scoping (`leadController`, `applicationController`,
  `activityController`, `leadDocumentController`, `leadEditRequestController`). The old
  3-way branch (admin / Agent-Partner-by-`createdBy` / counselor-by-`assignedTo`) is now
  driven by `canSeeAll` (see everything) and `canOwnLeads` (assignedTo-scoped vs
  createdBy-scoped), which generalizes correctly to `digital_ttl` — a role that didn't
  exist before this chunk, with `canSeeAll: true, canOwnLeads: false` ("sees everything,
  owns nothing" per the blueprint) — without any special-casing. `stageGate.js`'s
  manager-only Lost->New reopen now takes `actorCanSeeAll` instead of `actorRole`.
- **Deviation, called out explicitly**: reports (`GET /api/reports/overview`) is now
  gated by `canSeeAll` rather than the old admin-only check, which means `digital_ttl`
  gains Reports access it never had before. This is the flag system working as intended
  (Digital_TTL "sees everything but owns nothing" per the blueprint's own role
  description), not an oversight — flagged here since it's a real behavior change for a
  role that's new in this chunk.
- `updateCounselor` now blocks deactivation (`isActive: false`) if the employee still
  has non-terminal-status leads assigned, per `15_BLUEPRINT_ALERTS_ROLES.md`'s explicit
  "reassign before deactivate" rule — a real gap the old binary model never enforced.
- New migration script `server/scripts/migrateEmployeeRoles.js` (dry-run by default,
  `--apply` to write, `--rollback <backup-file>` to revert) — renames old-enum roles per
  the mapping above and backfills permission flags on every `Counselor` document,
  including ones whose role string doesn't change (e.g. `agent`) but predate this chunk
  and so never had flags written. `seedAdmin.js` updated to create `owner_board` accounts.
- Frontend (`client/src`): `AuthContext`'s stored `user` object now carries the flags
  (no context change needed — it's a passthrough); `Layout.jsx`, `Dashboard.jsx`,
  `Leads.jsx`, `LeadDetail.jsx`, `LeadNew.jsx`, `CountsContext.jsx`, `App.jsx`,
  `EmployeeLogin.jsx`, `Counselors.jsx`, `CounselorDetailPanel.jsx` all switched from
  `user.role === 'admin'` / hardcoded `['agent','partner']` checks to the matching
  permission flag(s), mirroring the exact backend gate each control depends on (e.g. the
  reassignment picker checks `canSeeAll && canOwnLeads`, matching `updateLead`'s guard
  exactly). Sidebar "Management" section now filters each nav item independently by its
  own required flag instead of being all-or-nothing behind a single admin check.
- **Not built in this chunk** (Chunk 14's job): a UI for editing an individual
  employee's permission flags independent of their role preset; role/permission
  management screens beyond the existing Counselor Management create/deactivate flow.

## 2026-07-30 — Agent/Partner Roles & Lead Edit Request Tickets (addendum, Chunk 13a/13b)
- **Not part of the original blueprint** — received directly from the user via chat,
  see `15_BLUEPRINT_ALERTS_ROLES.md` and `11_BLUEPRINT_DATA_MODEL.md`. Built directly
  on the existing simple `Counselor.role` enum (`counselor`/`admin`), not the blueprint's
  full 5-role/6-flag permission system, which doesn't exist in this codebase — that's a
  separate, larger, unrequested rewrite (Chunk 13 proper, still pending).
- `Counselor.role` enum gained `'agent'` (third-party admissions) and `'partner'`
  (official partners — coaching/TOEFL centres etc.). Same permission shape as every
  other role here: checked directly via `req.user.role`, not a flag.
- Added `Counselor.accountStatus` (`pending_approval`/`active`/`rejected`/`suspended`,
  default `active`), `orgName`, `approvedBy`, `approvedAt`. Only self-service signups
  (new `POST /api/auth/agent-partner/signup`, public) start `pending_approval` —
  every admin-created account (including an Agent/Partner an admin creates directly via
  the existing Counselor Management screen) starts `active` immediately, unchanged
  behavior. `employeeLogin` now rejects a `pending_approval`/`rejected`/`suspended`
  account with a 403 **after** the password check succeeds (never before — an
  account-status message must not be learnable by an unauthenticated guess). New
  admin-only `GET /api/counselors/pending`, `PATCH /api/counselors/:id/approve`,
  `PATCH /api/counselors/:id/reject`.
- **`Lead.createdBy` was declared on the schema but nothing ever wrote to it** — a
  pre-existing gap, fixed as part of this work since Agent/Partner attribution depends
  on it. `leadController.createLead` now sets it on every manual-intake lead.
- **Lead-ID prefix now depends on who created the lead**: `server/utils/leadCode.js`'s
  `generateLeadCode`/`formatLeadCode`/`ensureLeadCounterAtLeast` all gained a required
  `prefix` argument (`SATW` default, `AGT` for an Agent-created lead, `PRT` for
  Partner) — `Lead.js`'s `pre('validate')` hook resolves the prefix by looking up
  `createdBy`'s role. **Backward-compatible on purpose**: `SATW`'s `LeadCounter` keeps
  its original un-prefixed `_id` (just the date key), since changing it would silently
  reset the sequence and risk colliding with `SATW` codes already issued the same day;
  `AGT`/`PRT` get their own prefixed counter ids (`AGT-YYYYMMDD`/`PRT-YYYYMMDD`) since
  nothing has ever used them. `parseLeadCode`'s return value gained a `prefix` field
  (existing `dateKey`/`sequence` keys unchanged). Updated `leadCode.test.js` and
  `scripts/backfillLeadCodes.js` (hardcoded to `'SATW'` — every lead reaching that
  backfill predates this addendum) for the new signatures.
- **An Agent/Partner-created lead is always unassigned**, regardless of any
  `assignedTo` sent in the request body — they can intake but never own a lead
  (matching the blueprint's `Digital_TTL` shape), so it surfaces the same way any
  unowned lead already does. `leadController.js`'s role-scoping split into three
  functions: `scopeToRole`/`getLeadStats` (list/stats, Agent/Partner scoped by
  `createdBy`), `scopeToRoleOrChurnedTrainee` (unchanged — backs the *mutating*
  endpoints, so an Agent/Partner's own leads never match since `assignedTo` is never
  them), and a new `scopeForRead` (backs `getLead` only — lets an Agent/Partner read a
  lead they created). `updateLead` and `createFollowUp` both gained an explicit 403 for
  `agent`/`partner` roles, checked before the lookup, rather than relying on the
  incidental 404 the scope mismatch would otherwise produce — an explicit rejection
  reason beats a silent 404. `getLeadStats`'s aggregate pipeline gained the same
  `createdBy` ObjectId-cast fix `assignedTo` already needed (`Model.aggregate()`
  doesn't auto-cast a JWT string id the way `Model.find()` does — same bug class as the
  2026-07-27 dashboard-stats fix, caught proactively this time before it shipped).
- New `LeadEditRequest` model (`lead`, `requestedBy`, `requestedChanges`, `reason`,
  `status`, `reviewedBy`, `reviewedAt`, `reviewNotes`) — the ticket an Agent/Partner
  raises to correct a lead they can't edit directly. `requestedChanges` is restricted
  to a fixed allowlist (`EDITABLE_LEAD_FIELDS`, exported from the model: contact/profile
  fields only — never status, assignedTo, pipeline, consent, or financial fields),
  enforced both at the Zod validator and again at approval time (never trust a stored
  request is still a safe shape by the time an admin acts on it). New
  `POST /api/leads/:id/edit-requests` (Agent/Partner, only for a lead with
  `createdBy` = themselves), admin-only `GET /api/edit-requests`,
  `PATCH /api/edit-requests/:id/approve`, `PATCH /api/edit-requests/:id/reject` — same
  admin-only gating convention as the duplicate-review queue (no permission-flag system
  exists to scope this more finely yet).
- `ActivityLog.ActivityTypes` gained `EditRequested`/`EditApproved`/`EditRejected` (17
  values total) — the ticket lifecycle above writes one on request, approval (also logs
  it on the lead itself), and rejection.

## 2026-07-30 — Education-Level Cascade (ad hoc, off-roadmap)
- `Lead` gains 18 new optional fields: `{tenth,twelfth,diploma,bachelors,masters,phd}` ×
  `{Marks,Board,PassingYear}`, plus `diplomaAfterLevel` (`'tenth' | 'twelfth'`, default
  `''`). Marks is a string, not a number — real values are mixed formats ("85%",
  "8.5 CGPA"), not one comparable scale. Additive; the existing
  `highestQualification`/`qualificationSpecialization`/`passingYear` fields are
  unchanged in meaning and still used as-is when `highestQualification` is `'Other'`
  or blank (no defined cascade applies).
- **Diploma is a fork, not a fixed rung**: a polytechnic diploma commonly follows 10th
  directly, skipping 12th entirely, rather than always coming post-12th as first
  assumed. `diplomaAfterLevel` records which path applies per lead; blank/unset
  defaults to post-12th (the original assumption) so existing data isn't
  reinterpreted.
- **Bachelor's is a fork too**: commonly entered via lateral entry after a Diploma,
  not always directly after 12th. New `bachelorsAfterLevel` (`'twelfth' | 'diploma'`,
  default `''` = direct-after-12th) records which applies — and since Master's/PhD
  sit on top of a Bachelor's either way, the same fork (and, transitively, Diploma's
  own 10th/12th fork underneath it) now propagates through their cascades too, so a
  Master's lead who did 10th → polytechnic Diploma → Bachelor's (lateral entry) →
  Master's is asked for exactly that path, not a fictional 12th they never sat.
  Client-side resolution goes through a shared
  `getCascadeLevels(highestQualification, { diplomaAfterLevel, bachelorsAfterLevel })`
  helper instead of a fixed lookup table, so both forms stay in sync on both forks.
- `createLeadSchema`/`updateLeadSchema` accept all 18 (shared
  `EDUCATION_CASCADE_FIELDS` object, spread into both rather than duplicated), and
  `leadController.js`'s `createLead`/`updateLead` destructure and apply them the same
  way as every other profile field.
- `stageGate.js`'s `passingYear` check (PROFILED's own exit requirement) now resolves
  to whichever cascade field matches the lead's `highestQualification` (e.g.
  `bachelorsPassingYear` for a Bachelor's-qualified lead) instead of the old flat
  field, via a small `highestQualification -> level key` map. Falls back to the
  generic `passingYear` field when there's no defined level for the value on file.
- Client: new shared `constants/educationLevels.js` (`EDUCATION_LEVELS`,
  `CASCADE_BY_QUALIFICATION`, `BOARD_LABEL_BY_LEVEL`, `getCascadeLevels()`) drives a
  dynamic "Education History" block in both `LeadNew.jsx` (create) and
  `LeadDetail.jsx`'s Academic & Target Profile section (edit) — selecting a
  `highestQualification` reveals exactly the levels a real application needs
  (Bachelor's asks for 10th + 12th + Bachelor's, not Bachelor's alone), each with its
  own Marks / Board (labeled "University / Stream" from Bachelor's up, since that's
  what the field means at that level) / Passing Year. Selecting Diploma additionally
  shows a "Diploma taken after: 10th / 12th" choice, and Bachelor's/Master's/PhD show
  a "Bachelor's taken after: 12th / Diploma" choice (which reveals the Diploma
  question underneath it too, when applicable) — both change the cascade shown live.
  The old single "Passing Year" field only shows when no cascade applies.
- Verified live end-to-end: selecting Bachelor's Degree on Add Lead correctly reveals
  10th + 12th + Bachelor's; submitted with real values; confirmed all three levels'
  data persisted and displayed correctly on the Lead Detail page; advanced the lead
  through CONTACTED → PROFILED via the real API and confirmed the gate accepted it
  using `bachelorsPassingYear` while the old generic `passingYear` field was still
  null — proving the dynamic resolution, not just the old field, is what's actually
  being checked. Separately verified selecting Diploma defaults to 10th+12th+Diploma,
  switching "Diploma taken after" to 10th correctly drops 12th from the form, and
  switching back to 12th restores it. Also verified the full nested case: Master's
  Degree defaults to 10th+12th+Bachelor's+Master's; switching "Bachelor's taken
  after" to Diploma correctly inserts Diploma (10th+12th+Diploma+Bachelor's+Master's);
  additionally switching "Diploma taken after" to 10th correctly drops 12th entirely
  (10th+Diploma+Bachelor's+Master's) — confirming both forks compose correctly
  through Master's/PhD, not just at the level where each is first introduced. All
  test data deleted after.

## 2026-07-30 — Activity Audit Expansion (Chunk 12)
- `ActivityLog` extended with the blueprint's own taxonomy and field spec
  (`11_BLUEPRINT_DATA_MODEL.md` "05_Activity_Log"): new `activityType` (required enum —
  `Created`/`Call`/`WhatsApp`/`Email`/`Meeting`/`StageChange`/`DocUpload`/`DocVerified`/
  `Note`/`Merge`/`Alert`/`TaskComplete`/`Lost`/`Reopen`), plus `channel`, `subject`,
  `durationMinutes`, `outcome`, `nextActionSet`, `nextActionDateSet`, `stageAtTime`
  (Lead-status snapshot at the time of the activity — stored, not joined, so it stays
  readable years later). Additive — the existing `action` free-text slug and `meta`
  blob the frontend timeline already renders are unchanged, `activityType` layers the
  closed taxonomy on top rather than replacing them.
- **Immutability enforced at the schema level**, not just by omission of a route:
  `deleteOne`/`deleteMany`/`findOneAndDelete`/`remove` are blocked outright. Updates
  are blocked except for changing `entityId` alone — the one legitimate case
  (`mergeService.js` re-points a merged-away lead's history to the survivor; that's
  correcting attribution, not rewriting what happened). Mongoose's own
  `updatedAt`/`createdAt` timestamp injection is explicitly exempted from the guard —
  first version of this incorrectly flagged those as content edits and would have
  broken the real merge re-point, caught during live verification below.
- Every `ActivityLog.create` call site (13 of them, across 8 files) now tags an
  `activityType`. `updateLead`'s single combined write is now split by what actually
  changed this request: `StageChange` / `Lost` / `Reopen` / `Note` (a plain field edit
  has no dedicated type in the blueprint doc, so `Note` is the honest catch-all, not a
  fabricated enum value). `createFollowUp` now maps `FollowUp.type` directly onto
  `Call`/`Email`/`Meeting`/`Note`, and a churn event is tagged `Alert` (it's exactly
  the blueprint's own "stuck" alert condition, just detected locally rather than by
  the future alert engine). Application/duplicate-resolved/un-churn/soft-delete events
  have no matching blueprint type either — also mapped to `Note`.
- **Three real missing-write gaps fixed**: (1) creating a lead with inline notes wrote
  the `FollowUp` but never the matching `ActivityLog` entry every other follow-up path
  gets; (2) marking a document's HRDA/Apostille status `Completed` — literally what
  `DocVerified` means — wrote nothing at all; (3) deleting a document wrote nothing at
  all. All three now log.
- Verified live via a real HTTP flow (throwaway admin + leads, all deleted after):
  create-with-note → Created + Note; assign/fill fields → Note; advance stage →
  StageChange with the right `subject`/`outcome`; log a call → Call; mark Lost without
  a reason → still correctly 400-rejected; with a reason → Lost with `outcome` = the
  reason; reopen → Reopen; upload a document → DocUpload; mark HRDA Completed →
  DocVerified (previously silent); delete the document → Note (previously silent).
  Separately verified the immutability guard: direct content edit blocked, direct
  delete blocked, record confirmed byte-for-byte intact after both attempts, and an
  entityId-only re-point allowed — then ran an actual duplicate-lead merge through the
  real API and confirmed the loser's own `Created` activity correctly re-pointed to
  the survivor's timeline under the new guard.

## 2026-07-30 — Pipeline UI Migration (Chunk 11)
- No schema changes. New `GET /api/config/pipeline-stages` (`configController.js` /
  `routes/config.js`) exposes the existing `PipelineStage` config (order,
  allowedNextStages, requiredFieldsToExit/Docs, terminal) to the frontend — the
  "frontend and backend share the same config" piece the chunk's acceptance criterion
  asks for; nothing here duplicates `server/services/stageGate.js`'s own logic, it just
  reads the same collection.
- **Real bug fixed**: `updateLead`'s response never re-populated `assignedTo` /
  `duplicateOfLeadId` (unlike `getLead`), so *any* PATCH — not just ones touching
  assignedTo — silently degraded the panel's Assigned To display back to an
  unpopulated ObjectId once the client swapped in the response's `lead`. Only visible
  once the Lead Detail panel started doing more inline saves (this chunk's Pipeline
  Requirements fields), but the bug predates it. Fixed by populating both before
  returning, matching `getLead`.
- Client: Lead Detail's status control is now driven by the fetched config —
  buttons for exactly the current stage's `allowedNextStages` (LOST included
  automatically, since it's just another allowed transition; the manager-only reopen
  from LOST→NEW is the same "NEW" button, gated 403 server-side as before) instead of
  a dropdown listing all 16 regardless of legality.
- **Real UX bug fixed**: the Lost-reason input only rendered once `lead.status`
  was already `'LOST'`, but reaching `LOST` required a reason first — there was no
  way to actually type one through the UI. Now shown whenever `LOST` is a legal next
  stage, not only after the fact.
- New data-driven "Pipeline Requirements" section in the Lead Detail panel — renders
  an editable control for each of the *current* stage's `requiredFieldsToExit`
  (registry in `LeadDetailPanel.jsx` maps each PipelineStage field key to the actual
  Lead field and input type). Gate-failure checklist items are now clickable: field
  failures scroll to and briefly highlight the matching input; document/attestation
  failures jump to Attachments; the two Application-collection-derived checks
  (`submittedApplication`, `offerOnFile`) jump to the Applications section.
- Extracted `client/src/constants/leadFieldOptions.js` (country suggestions, course
  levels, intakes, qualifications) out of `LeadNew.jsx` so the create and edit forms
  can't drift into different option sets for the same field.
- Confirmed already-current from Chunk 9 and left unchanged: `StatusBadge`'s labels/
  colors, the Dashboard pipeline bar, `CounselorDetailPanel`'s breakdown, and the
  Leads-list status filters/reports — all already iterate the full 16-stage set.
- Verified live end-to-end (Playwright, throwaway leads + admin account, all deleted
  after): NEW's restricted button set (Contacted/Lost only); gate failure on empty
  attempt; clicking a field failure scrolls to and highlights it; filling it inline
  and re-attempting narrows the failure list; clicking the assignedTo link failure
  jumps to Contact Info; assigning there and re-attempting succeeds and the panel
  correctly reflects the assignment post-transition (confirms the populate fix);
  CONTACTED's own requirements render correctly; Lost-reason enforcement with the
  reason field now actually reachable pre-LOST; reopen button correctly labeled
  "Admin only" and succeeds via the API. **Not built** (flagged, not faked): dedicated
  stage-specific workflow UIs (shortlist builder, visa checklist, etc.) — those are
  later chunks; this one only makes each stage's own gate requirements fillable and
  discoverable.

## 2026-07-29 — Existing Lead Migration (Chunk 10)
- No schema changes. `server/services/stageGate.js` refactored to extract the shared
  required-fields/docs/attestation loop into `evaluateExitRequirements()`, and a new
  exported `getExitReadiness(lead)` reuses it read-only (no target status needed) —
  the single-source-of-truth gate is still the only place that logic lives.
- `server/scripts/migrateLeadStatuses.js` (Chunk 9) extended to satisfy Chunk 10's
  remaining deliverables:
  - **Missing-stage-data report** — for every lead (post-migration state, in-memory),
    runs `getExitReadiness()` and lists which required fields/docs/attestations are
    still missing for its *current* stage. Not a migration failure — flags real data
    gaps (e.g. a migrated `PROFILED` lead missing `budgetRange`) that existed before
    the migration and now simply have a name.
  - **Rollback preparation** — every `--apply` run writes a timestamped JSON backup
    (`server/scripts/migration-backups/<ts>-lead-status-migration.json`) with each
    changed lead's prior status/lostReason *before* writing anything. New
    `--rollback <file>` mode (dry-run by default, `--apply` to write) reverts from
    that file, skipping any lead whose status no longer matches what the migration
    set it to (i.e. it moved on for real since) rather than clobbering later work.
  - **Safe resume** — `bulkWrite`'s partial failures are now caught explicitly and
    reported per-index rather than aborting the whole run; combined with the existing
    idempotent already-migrated check, a rerun after a partial failure only retries
    what didn't succeed.
- Verified live against the dev DB: dry-run/apply/idempotent-rerun cycle (unchanged
  from Chunk 9), plus a full rollback round-trip using a throwaway old-style lead —
  migrate → verify new stage → rollback dry-run → rollback apply → confirmed reverted
  to original status/lostReason via direct Mongo read — and the stale-backup safety
  skip (rolling back an old backup after the lead advanced further does not stomp on
  the newer state). All test data and backup files deleted after verification.

## 2026-07-29 — Sixteen-Stage Pipeline Backend (Chunk 9)
- **`Lead.status` enum replaced outright** — the original 6-status pipeline
  (new/contacted/qualified/application_started/enrolled/lost/merged) is gone, replaced
  by the 16 blueprint stages (`NEW` through `MERGED`, uppercase, matching
  `server/seed/pipelineStages.js`'s existing PipelineStage config exactly). Product
  decisions confirmed explicitly before this change: pipeline replaces (not runs
  alongside) the old one; no on-hold/nurture stage (matches the blueprint exactly);
  `qualified`→`PROFILED` and `application_started`→`APPLICATION` (both "Inferred"
  confidence per the doc, approved rather than assumed); historic `lost` leads without
  a reason get a placeholder (`"Migrated — reason not recorded"`), not left invalid.
- `Lead.previousStage` (String, default null) — new, alongside the existing
  `stageEnteredAt` (Chunk 2), completes "previous-stage and stage-entered timestamps."
- Six new minimal boolean/field additions so every stage's exit gate has something
  real to check: `shortlistSaved`, `visaFormSubmitted`, `financialsSubmitted`,
  `travelPlanConfirmed`, `housingPlanConfirmed`, `forexPlanConfirmed`. No dedicated
  workflow UI for most of these yet (that's Chunks 11/17/19's job) — they're plain
  editable fields via `PATCH /api/leads/:id` for now. Several other blueprint
  "required fields" reuse existing Chunk 2 fields instead of adding redundant ones:
  `depositProof`→`depositDate`, `visaReceipt`→`visaDate`, `visaResult`→`visaStatus`,
  `enrollmentConfirmation`→`enrolledUniversity`.
- New `server/services/stageGate.js` — the ONE centralized transition check
  (13_BLUEPRINT_PIPELINE_GATES.md's own requirement: "a second inline copy will drift
  silently"). Evaluates all five gate conditions (allowed-next-stage, required fields,
  required docs, HRDA/Apostille attestation, LOST-reason enforcement) plus
  manager-only reopen (`LOST`→`NEW`). Returns structured failures
  (`[{ type, item, status }]`), never a string — `server/utils/response.js`'s `fail()`
  and `ApiError` were extended with an optional `data` payload (backward-compatible,
  defaults to `null`) specifically so these structured failures reach the client.
  - `APPLICATION`/`OFFER` exits derive from the `Application` collection's own status
    enum, per the blueprint's explicit instruction that those two gates read from
    Application, not lead fields — not a new redundant Lead field.
  - Required-docs-to-exit (named document-type keys like `"offer_letter"`) have no
    per-requirement instance tracking yet (Chunk 16/18's `DocumentRequirement` system)
    — best-effort proxy is a document *count* check against `LeadDocument`, honestly
    not claiming to verify *which* documents were uploaded.
  - HRDA/Apostille is a **real** check against `LeadDocument.hrdaStatus`/
    `apostilleStatus` (already existed from the Attachments feature) — evaluated only
    at the `VISA_PREP` exit specifically, matching the per-stage detail table's own
    framing (applying the general 5-condition rule to every earlier transition would
    nonsensically block a Germany lead at `NEW`→`CONTACTED`).
- **Bug found and fixed during verification**: `updateLeadSchema`/`updateLead` never
  accepted `nextAction` or any of the profile fields (`targetCountry1`,
  `highestQualification`, `budgetRange`, etc.) after creation — only at creation time.
  Since `NEW`'s and `CONTACTED`'s own exit gates require exactly those fields, a
  counselor could never actually advance a lead past `NEW` through the API at all.
  Fixed by adding all of them to `updateLeadSchema` and `updateLead`.
- `updateLead` now applies non-status field changes to the in-memory lead *before*
  evaluating the gate, so a single request that both fills a missing field and
  advances the stage is judged on the prospective state, not the stale one — otherwise
  a counselor could never fill a field and advance in the same action.
- Migration: `server/scripts/migrateLeadStatuses.js` (dry-run default, `--apply` to
  commit, idempotent). Run against the dev database — all 8 existing leads mapped
  cleanly, no historic `lost` leads needed a placeholder reason.
- `scopeToRole`, `createFollowUp`'s churn-exclusion check, `counselorController.js`,
  `reportController.js`, `duplicateController.js`, `mergeService.js`,
  `webhookController.js`, `authController.js`, `leadImportController.js` — every
  hardcoded lowercase status literal updated to the new uppercase codes.
- Frontend: `StatusBadge.jsx` gained 4 new badge colors (docs/shortlist, offer/deposit,
  visa, pre-departure phases) for the 16 stages, plus a new `LEAD_STATUS_COLORS`
  export consumed by `Dashboard.jsx` and `CounselorDetailPanel.jsx` instead of each
  keeping its own now-stale duplicate color map. `LeadDetailPanel.jsx`'s status
  change/Mark Lost actions now render the gate's structured failure list as a visible
  checklist instead of leaving a rejected PATCH as an unhandled promise rejection.
- Verified live end-to-end (33+ automated checks across several scripts, plus a real
  browser session): stage-skip rejection, required-field rejection with correct
  per-field messages, same-request field-fill-and-advance, `LOST` without reason
  rejected, manager-only reopen (403 for a non-admin, 200 for admin), document-count
  gate, `shortlistSaved` gate, Application-derived `OFFER` gate, HRDA attestation gate
  (blocked while `Pending`, passes once `Completed`), churn un-churning on forward
  progress with the new stage codes, and the Dashboard's 16-segment pipeline bar.

## 2026-07-29 — Merge Workflow (Chunk 8)
- Added `'merged'` to `Lead.status`'s enum — terminal, set only by the merge workflow.
  The record is never deleted; `duplicateOfLeadId` (existing since Chunk 2, unused
  until now) names the survivor.
- Added `DuplicateMatchLog.incomingLeadId` (ObjectId ref Lead, default null) — the lead
  a given duplicate check actually produced, if any (null for a hard-tier check, since
  nothing gets created). Backfilled by each of the four intake controllers right after
  `Lead.create()` succeeds, via `duplicateEngine.js`'s new `linkDuplicateLog()` — the
  check necessarily runs *before* creation, so the id isn't known at write time.
  Without this, resolving a specific flagged lead couldn't be traced back to the log
  row that flagged it without a fragile name/email heuristic.
- New `server/services/mergeService.js` — `prepareMerge()` (read-only: picks the
  survivor by older `leadCode`, computes which fields actually conflict) and
  `executeMerge()` (applies the operator's per-field resolutions, re-points every
  record type in this app that references a Lead — `ActivityLog`, `FollowUp`,
  `Application`, `LeadDocument` — sets the loser to `status: 'merged'`, logs the merge
  on the survivor). The blueprint doc only names `ActivityLog`/`LeadDocument`
  explicitly (it doesn't know our schema); `FollowUp`/`Application` are re-pointed too,
  since leaving them attached to a superseded lead would break "all related
  information remains available from the surviving lead."
- New `GET /api/duplicates` (review queue), `GET /api/duplicates/compare/:idA/:idB`
  (read-only field comparison), `POST /api/duplicates/merge`, `POST
  /api/duplicates/:id/resolve` ("distinct person," no merge) — all admin-only, no
  permission-flag system exists yet (Chunk 13).
- `listLeads`/`getLeadStats` (`scopeToRole`) now exclude `status: 'merged'` — merged
  leads are superseded, not deleted, and stay reachable directly via `getLead`
  (`scopeToRoleOrChurnedTrainee` deliberately does *not* apply this exclusion, so
  opening one by id still works and shows a "merged into X" banner).
- **Bug found and fixed during verification**: the queue's own query used
  `duplicateFlag: { $ne: 'No' }`, which incorrectly included leads created *before*
  this field existed on the schema (unset/missing, which Mongo's `$ne` treats as "not
  equal to No"). Changed to an explicit `{ $in: ['ALERT', 'REVIEW'] }`.
- "Owner notifications" (blueprint) — no real notification system exists yet (Chunk 21
  is blocked on channel approval). Implemented as a visible `ActivityLog` entry on the
  survivor naming both prior owners, not a push/email.

## 2026-07-29 — Acquisition source field
- Added `Lead.acquisitionSource` (String, enum of the blueprint's 11 "Sources" plus '',
  default '') — `17_BLUEPRINT_REFERENCE_DATA.md`'s marketing/acquisition channel
  (`BTL_Society`, `Digital_Meta`, `Referral`, etc.), deliberately a **different field**
  from the existing `Lead.source` (which tracks which system pathway created the
  record — manual/webhook/csv/student-signup). The `BTL_` prefix is stored exactly as
  the blueprint specifies since a future KPI dashboard query matches on it.
- Required only on manual intake (`/leads/new`), enforced client-side there, same
  pattern already used for Mobile/City in that form — not schema-required, since none
  of the other three creation paths (webhook, CSV import, student registration) has
  this concept yet.

## 2026-07-29 — Consent and Compliance (Chunk 5)
- Added `Lead.consentMarketing`, `Lead.consentShareUniversity` (Boolean, default false —
  informational only, never gate lead creation), `Lead.privacyNoticeVersion` (String,
  stamped from the new `server/config/consent.js` at capture time, never rewritten
  afterward), `Lead.consentChannel` (String — which intake channel captured consent).
  `Lead.consentDataProcessing`/`consentCapturedAt` already existed from Chunk 4.
- **Consent enforcement extended to every lead-creation path**, not just manual intake:
  - Manual (`/leads/new`): already enforced (Chunk 4); now also captures the two
    optional consent flags and stamps `consentChannel`/`privacyNoticeVersion`.
  - Student registration (`POST /api/auth/student/register`): now requires an
    affirmative `consentDataProcessing` — **registration itself is rejected**, not just
    the lead-creation side effect, since the student is providing their own data
    directly. `authValidators.js`'s `studentRegisterSchema` gained the field.
  - CSV/Excel import: `parseLeadFile.js` gained a `consent` column (aliased headers).
    A row missing/false consent is rejected in the preview, same bucket as "missing
    email" — not silently defaulted to `false` and created anyway. `commitImport`
    re-validates it independently (via `importRowSchema`) rather than trusting the
    previewed rows, consistent with this endpoint's existing "never trust the client"
    convention.
  - WordPress webhook (covers the future chatbot channel too, same endpoint):
    `wordpressLeadSchema` now requires `consent: true` in the payload. **Nothing calls
    this endpoint from a real form yet** (Part B of `08_LEAD_CAPTURE_CHANNELS.md` is
    still unbuilt), so this doesn't break anything live — but the WordPress developer
    will need to add a consent checkbox and send `consent: true` before Part B ships.
    Documented in that file.

## 2026-07-29 — Duplicate Detection Engine (Chunk 6)
- Added `DuplicateMatchLog` (`incomingName`, `incomingMobile`, `incomingEmail`, `tier`,
  `rulesFired`, `matchedLeadIds`, `channel`, `actionTaken`, `resolvedBy`, `resolvedAt`).
  Written on **every** duplicate check, including clean creates with no match —
  per the blueprint, the "no match" record is what later proves a duplicate wasn't
  detectable at the time it was missed.
- Extended `Lead.duplicateFlag` enum from `['No', 'ALERT']` to `['No', 'ALERT', 'REVIEW']`
  — `ALERT` is a soft-tier match (DUP-03..06), `REVIEW` is the low-severity
  phonetic-only match (DUP-07), kept distinguishable for a future work-queue UI
  (Chunk 7) to prioritize.
- New `server/services/duplicateEngine.js` implements all 7 blueprint rules (DUP-01
  through DUP-07) and returns `{ tier, rulesFired, matches }` where tier is one of
  `hard`/`soft`/`review`/`none`. DUP-07 (phonetic name + last-4 mobile digits) uses the
  `double-metaphone` npm package (zero dependencies, MIT, from the same maintainer as
  several other well-known small text-processing packages) — Soundex was explicitly
  ruled out by the blueprint doc as weak on Indian names; verified live that it groups
  Rahul/Rahool and Priya/Preeya while keeping Amit/Sumit distinct.
- **Wired into all four existing intake paths** — manual (`leadController.js`), student
  registration (`authController.js`), CSV/Excel import (`leadImportController.js`,
  at commit time only — not during preview, so abandoned previews don't pollute the
  audit trail), and the WordPress webhook (`webhookController.js`). Each replaces its
  previous ad-hoc `buildDuplicateLeadQuery` hard-check with the shared engine; hard-tier
  behavior (block, return the existing lead) is unchanged, soft/review-tier leads are
  now created flagged via the new `duplicateFieldsFromResult()` helper instead of
  passing through unflagged as before.
- Extracted `escapeRegex()` into `server/utils/escapeRegex.js` (previously duplicated
  privately in `leadController.js`) since the duplicate engine's name-matching rules
  need the same regex-escaping.
- **Not in this chunk** (per `19_IMPLEMENTATION_CHUNKS.md`'s own split): no UI wiring
  into `/leads/new` yet (Chunk 7 — the two-step intake flow with hard-match blocking
  and soft-match review in the browser) and no merge workflow (Chunk 8). Today, a
  soft/review match is silently created-and-flagged with no visible indicator anywhere
  in the UI yet — the data is there (`duplicateFlag`, the match log) but nothing
  surfaces it to a counsellor until Chunk 7 builds that screen.

Mongo has no formal migrations — this file is the substitute (per `04_AI_WORKFLOW_RULES.md`).
Every schema/field addition gets a dated entry here.

## 2026-07-25 — Initial schema (Unit 1)
- `Counselor` — employee login (counselor/admin role), `isTrainee` flag for future churned-lead
  visibility.
- `Student` — student portal login, `interests` array drives targeted document visibility,
  `lead` back-reference to the lead auto-created on signup.
- `Lead` — pipeline status (`new → contacted → qualified → application_started → enrolled`,
  or `lost`), `source` tracking (`wordpress_form` / `student_portal_signup` / `csv_import`),
  `dedupKey` unique index for webhook/import idempotency. No `churned` status yet — deferred
  until the churn-logic open questions in `06_PROGRESS_TRACKER.md` are resolved.
- `FollowUp` — interaction log against a lead.
- `Application` — post-lead application tracking with an embedded document checklist.
- `Document` — brochure/library entry, `categories` array for targeted visibility (empty =
  visible to all students).
- `CallLog` — schema only for now; populated once the Exotel calling unit is built.
- `ActivityLog` — generic audit trail for lead/application writes.

## 2026-07-25 — Counselor admin UI (Counselor Management screen)
- `Counselor.phone` — optional contact number, needed for the admin-facing counselor
  management screen (`ui-design/crm-ui.html` reskin).

## 2026-07-25 — Add Lead UI
- `Lead.source` enum gained `'manual'` — leads created directly by an employee (e.g. from a
  phone call) via `POST /api/leads` were previously mislabeled `wordpress_form`, which would
  have silently skewed the Reports "Lead Source Breakdown". Fixed alongside adding the
  Add Lead modal.

## 2026-07-27 — Duplicate-detection rewrite (email OR phone, not a combined hash)
- Removed `Lead.dedupKey` (a single hash of email+phone — required BOTH to match). Its
  live unique index (`dedupKey_1`) was explicitly dropped from the database as part of
  this change — leaving it in place would have broken lead creation the moment a second
  lead lacked the now-unused field (a non-sparse unique index treats "missing" as a
  colliding value).
- Added `Lead.normalizedPhone` (digits-only, non-unique index) — duplicate checks now query
  `{ $or: [{ email }, { normalizedPhone }] }` via `utils/dedupKey.js`, so a match on
  *either* field is treated as the same person, not requiring both. Per explicit product
  decision. Known accepted tradeoff: two different people sharing one phone number (e.g. a
  shared office/family line) would be treated as duplicates too.
- Also surfaced, not yet fixed: `normalizePhone` strips punctuation/spacing but not country
  codes, so `9876543210` and `+91 9876543210` (the same real number) still won't match.

## 2026-07-27 — Churn / lead-recycling feature
- `Lead.isChurned` (Boolean, default false) — a flag rather than a `status` value, so it
  doesn't disturb existing status-based logic (Dashboard pipeline bar, Reports conversion
  calc, `LeadStatuses`).
- `Lead.callCountSinceLastProgress` (Number, default 0) — counts `FollowUp(type:'call')`
  entries since the last forward pipeline move, **not** `CallLog` entries as
  `02_ARCHITECTURE.md` originally specified — `CallLog` only gets populated once the
  (currently deferred) Exotel telephony integration exists, so it had nothing to trigger
  off yet. Counselors already log calls today via the existing follow-up form, so churn
  counting hooks into that instead. Documented as a deliberate deviation in
  `06_PROGRESS_TRACKER.md`.
- Reaches 10 → `isChurned = true` (only for leads not already `enrolled`/`lost`, which are
  treated as resolved rather than "stuck"). Forward pipeline progress resets the counter
  to 0 and un-churns the lead (an un-churn IS "a practice call led to real progress" —
  no separate approval step). Reassignment resets the counter but does not un-churn on
  its own. All three behaviors are explicit product decisions, not defaults.
- `Counselor.isTrainee` now also travels in the employee JWT (`utils/jwt.js`) and the
  `employeeLogin` response, alongside `role` — needed so `GET /api/leads/churned` and the
  lead-scoping helpers can tell a trainee apart from a regular counselor without a DB
  lookup on every request. Same staleness tradeoff as `role`: takes effect on next login.

## 2026-07-27 — Document category tabs + bulk upload/download
- `Document.category` (String enum: `brochure` / `ppts` / `trainings_and_forms` /
  `expenses` / `others`, required) — fixed document-type classification driving the new
  filter tabs and bulk upload/download. Deliberately separate from the existing
  `Document.categories` array, which keeps its original job of targeting student
  visibility by interest and is untouched by this change. A one-off migration script
  backfilled `category: 'others'` on the 6 documents that predated this field, so nothing
  silently dropped out of the filtered tabs.
- `Document.fileFormat` (String, default `''`) — Cloudinary's detected format (e.g.
  `"pdf"`), captured from the upload response. The Cloudinary `public_id` has no file
  extension, so this is what gives bulk-download zip entries a usable filename.

## 2026-07-27 — Bug fix: Preview/Print always downloaded instead of displaying inline
- Root cause (verified live against the real account): document uploads strip the file
  extension from the Cloudinary `public_id` (`documentController.js`, all 3 upload call
  sites). For `resource_type: 'raw'` — used for every document except actual
  images/videos, i.e. virtually all brochures/PDFs — Cloudinary does **no** content
  inspection at all, unlike images. Without an extension in the public_id, it serves the
  file as generic `Content-Type: application/octet-stream` with
  `Content-Disposition: attachment` by default, so the browser force-downloads it
  regardless of which link (Preview/Download/Print) was clicked.
- Fixed: raw uploads now keep the extension in the public_id (`buildFilename()`);
  image/video uploads still strip it (Cloudinary auto-appends its own detected
  extension for those, so keeping one would double it, e.g. `photo.jpg.jpg`).
  `fileFormat` now also falls back to the original filename's extension when
  Cloudinary's own `result.format` is empty (true for every raw upload — raw resource
  type never returns a detected format).
- **New blocker surfaced by this fix, requires action in the Cloudinary dashboard, not
  code**: this Cloudinary account has "Restricted file types for delivery" (PDF/ZIP) on
  its default setting. Verified live: `.pptx`/`.docx` deliver fine (200) once the
  extension fix above is applied, but `.pdf`/`.zip` return 401 "deny or ACL failure" —
  for **every** delivery mode (inline and `fl_attachment`), not just inline. This is a
  Cloudinary account-level security default (anti-XSS precaution for PDF/ZIP
  specifically), not something a URL flag or SDK call can bypass. To fix: Cloudinary
  Console → Settings (gear icon) → Security tab → "Restricted file types for delivery"
  → allow PDF and ZIP delivery → Save. Until that's toggled, PDF/ZIP documents will
  continue to 401 on Preview/Download/Print; every other file type (images, pptx, docx,
  xlsx, etc.) is unaffected and works correctly with this fix.
- Pre-existing documents uploaded before this fix (public_id has no extension) are
  **not** automatically migrated — their original file type isn't recorded anywhere
  (`fileFormat` was empty for all raw uploads), so a blind migration can't be done
  safely. Recommend re-uploading them via the existing "Replace" action once the
  Cloudinary setting above is fixed.
## 2026-07-28 — Database-backed blueprint configuration foundation
- Added configuration models for pipeline stages, country processes, document
  requirements, alert rules, scoring factors, and communication templates. Every set has
  a unique natural key and can be changed in MongoDB without redeploying application code.
- Added seed data transcribed from blueprint docs 13–16 and an idempotent
  `scripts/seedConfig.js` runner. Preview is the default; `--apply` performs upserts.
  Seed execution never deletes rows and reports obsolete database rows for human review.
- Ambiguous blueprint rules are stored with `decisionStatus: 'pending'` and an explicit
  note instead of silently selecting behavior (USA Apostille, UAE path, conditional
  documents, working-day SLA, no-owner cadence, and first-contact timing).
- The document blueprint describes "28" definitions but its individually coded tables
  contain 29 rows (9 general + 20 country-specific). All 29 coded rows are seeded; the
  discrepancy is retained here for business review rather than dropping a real document.

## 2026-07-28 — Blueprint lead master foundation and human-readable Lead IDs
- Added `Lead.leadCode`, assigned automatically on validation in the form
  `SATW-YYYYMMDD-NNNN`. The date uses the `Asia/Kolkata` business day and the sequence is
  allocated atomically through the new `LeadCounter` model, keyed by date.
- Added the additive blueprint fields for provenance, alternative contact details,
  location, academic profile, country/intake interests, parent details, stage/ownership
  timestamps, next action, priority, score, duplicate state, enrollment outcome, visa,
  and HRDA/Apostille requirements. Existing equivalent fields (`name`, `phone`, `email`,
  `assignedTo`, `nextFollowUpDate`, `lostReason`, and soft deletion) remain authoritative
  and were not duplicated.
- The existing six-value `status` pipeline is intentionally unchanged. Its migration to
  the blueprint's 16 gated stages belongs to the separately reviewed pipeline units.
- Added `scripts/backfillLeadCodes.js`, which defaults to a read-only chronological
  preview and requires `--apply` to assign codes to historic leads. It is resumable,
  synchronizes counters with existing codes, and never deletes or otherwise migrates a
  lead.

## 2026-07-28 — Indian phone normalization
- Moved phone normalization into the shared `utils/normalizePhone.js` utility while
  preserving the existing `utils/dedupKey.js` export used by all intake controllers.
- Indian mobile representations with `+91`, `91`, `0`, or `091` prefixes now normalize
  to the same 10-digit national number when (and only when) removing the prefix leaves
  exactly 10 digits. Ambiguous foreign or malformed values remain digits-only rather
  than being guessed at.
- Added `scripts/renormalizePhones.js`. It defaults to a read-only dry run, reports every
  changed value and normalized-phone collision group, and requires `--apply` before
  updating existing `Lead.normalizedPhone` values. It never merges or deletes leads.

## 2026-07-29 — Dedicated Add Lead page (Chunk 4)
- Added `Lead.consentDataProcessing` (Boolean, default false) and `Lead.consentCapturedAt`
  (Date, default null) — minimal, enforced DPDP consent capture at intake, ahead of the
  full `Consent` model (Chunk 5). `createLeadSchema` requires the flag to be `true` and
  the controller stamps the timestamp server-side; this field is additive input to
  Chunk 5's model, not something it replaces.
- No other schema changes — every other field the new `/leads/new` page collects
  (identity, contact, location, academic profile, country/intake interests, parent info,
  ownership/priority, next action) already exists on `Lead` from the 2026-07-28 blueprint
  lead master unit. "Initial notes" is deliberately **not** a new `Lead` field — the
  create endpoint writes it as a `FollowUp(type: 'note')` instead, matching how every
  other note on a lead is already logged.

## 2026-07-29 — Per-lead document attachments (Apostille/HRDA tracking)
- Added `LeadDocument` (`lead`, `name`, `fileUrl`, `fileKey`, `fileFormat`,
  `apostilleStatus`, `hrdaStatus`, `uploadedBy`, `deletedAt`, timestamps).
  `apostilleStatus`/`hrdaStatus` are each an independent 3-value enum (`Not Required` /
  `Pending` / `Completed`) per document, not a single lead-level flag — a lead can hold
  several documents in different attestation states at once (e.g. passport already
  apostilled, degree certificate still pending).
- Deliberately separate from the existing `Document` model. `Document` is the shared
  brochure/marketing library, uploaded by employees and downloadable by students.
  `LeadDocument` is confidential inbound paperwork (marksheets, apostilled
  certificates) scoped to one lead and visible only to employees — same distinction
  the blueprint docs (`19_IMPLEMENTATION_CHUNKS.md` Chunk 9/16) draw between the two,
  reused here as a lightweight version rather than the full verification/waiver
  workflow those later chunks describe.
- New `server/utils/cloudinaryFile.js` — extracted `resourceTypeFor`/`buildFilename`/
  `fileExtension` out of `documentController.js` (unchanged behavior, just no longer
  copy-pasted) so `leadDocumentController.js` reuses the exact same Cloudinary
  delivery-quirk handling instead of risking it drifting between two copies.
- New `GET/POST /api/leads/:id/documents`, `PATCH/DELETE /api/leads/:id/documents/:docId`
  — same admin-sees-all / counselor-sees-own-assigned scoping as every other lead
  sub-resource. Upload writes a `document_uploaded` ActivityLog entry so it shows up in
  the lead's activity timeline like every other material change.

## 2026-07-29 — Custom cities for the Location dropdown
- Added `CustomCity` (`state`, `city`, `cityLower`, `createdBy`, timestamps) — user-added
  cities that aren't in the frontend's static state-to-city list
  (`client/src/constants/indiaLocations.js`). Deliberately holds only the additions, not
  a full mirror of the static list; the frontend merges the two so the dropdown always
  reflects both.
- Unique compound index on `(state, cityLower)` — case-insensitive de-dup so "Pune" and
  "pune" added by two different counselors collapse to one entry. Adding an
  already-existing (state, city) pair is idempotent (`created: false`), not an error.
- New `GET/POST /api/locations/cities` (employee-only). Not scoped by role — any
  counselor can add a city, since this is shared reference data, not per-user state.

## 2026-07-29 — Qualification specialization
- Added `Lead.qualificationSpecialization` (String, default '') — what a Diploma/
  Bachelor's/Master's/PhD/Other qualification is *in* (e.g. "Computer Science"). Not
  restricted to only save when relevant; the `/leads/new` page conditionally shows the
  input once `highestQualification` is more specific than 10th/12th, but the schema
  itself doesn't enforce that pairing.
## 2026-08-03 — Commission and incentive structure (Chunk 23a)
- Added dated `CommissionRate` configuration for Agent, Partner, and Counsellor payouts.
  The three seeded rows remain explicitly `[TBD]`/`pending`; the API refuses to create
  payout transactions from them, so no fabricated commission figures can ship.
- Extended `Transaction` with the three outbound payable types, `payeeType`, `payee`,
  `commissionRate`, and an immutable-at-recording `rateSnapshot`.
- Added the manual Pending → Approved → Paid workflow and independently queryable
  per-payee payable, approved, and paid totals.
## 2026-08-03 — Communication templates (Chunk 26)
- Activated the eight seeded `CommTemplate` records with editable subject/body copy,
  stage/channel metadata, supported variables, and a marketing-consent flag.
- Added server-side preview and delivery using one substitution engine for `{Name}`,
  `{Country}`, and `{University}`. Email uses configured SMTP; Call and WhatsApp are
  recorded as logged communications until their external integrations exist.
- Every successful communication writes an immutable, channel-matched `ActivityLog`.
  Lead access and consent are enforced server-side; TPL-08 also requires marketing consent.
