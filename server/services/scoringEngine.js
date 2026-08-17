import Lead from '../models/Lead.js';
import ActivityLog from '../models/ActivityLog.js';
import LeadDocument from '../models/LeadDocument.js';
import ScoringFactor from '../models/config/ScoringFactor.js';

// 16_BLUEPRINT_MODULES.md "Lead scoring" (Chunk 24) — the ONE centralized scoring
// implementation, same "never a second inline copy" discipline as stageGate.js/
// duplicateEngine.js. ScoringFactor (Chunk 3) stays the database-backed source of
// truth for *point values* (an admin can retune 15 -> 12 without a deploy); the
// *condition* logic below is necessarily code, same split stageGate.js's FIELD_CHECKS
// already uses between PipelineStage config and its own evaluation functions.

const PROFILE_COMPLETENESS_FIELDS = ['targetCountry1', 'targetCourseLevel', 'targetIntake', 'highestQualification'];

function countFilledProfileFields(lead) {
  return PROFILE_COMPLETENESS_FIELDS.filter((f) => !!String(lead[f] || '').trim()).length;
}

const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

// targetIntake is a fixed "Month Year" string (client/src/constants/leadFieldOptions.js
// TARGET_INTAKES), e.g. "September 2026" — not a Date field. Returns null if unparseable
// rather than guessing, so urgency simply scores 0 instead of a fabricated tier.
function parseIntakeMonthsAway(targetIntake) {
  const match = String(targetIntake || '').trim().match(/^([A-Za-z]+)\s+(\d{4})$/);
  if (!match) return null;
  const monthIndex = MONTH_NAMES.indexOf(match[1].toLowerCase());
  if (monthIndex === -1) return null;
  const year = Number(match[2]);
  const now = new Date();
  return (year * 12 + monthIndex) - (now.getFullYear() * 12 + now.getMonth());
}

// Each evaluator returns true/false ("did this specific factor's condition match"),
// never a point value directly — the row's own `points` from ScoringFactor (DB) is what
// actually gets awarded, so retuning a value there takes effect without a code change.
// Grouped tiers (Source quality / Profile completeness / Engagement / Urgency) are
// mutually exclusive by construction: at most one evaluator per group returns true for
// a given lead, since each checks the specific condition the blueprint's table assigns
// to that row and nothing else.
const EVALUATORS = {
  // Two blueprint ambiguities, resolved by explicit approximation (not silently
  // guessed) — see 19_IMPLEMENTATION_CHUNKS.md Chunk 24 / server/models/CHANGELOG.md:
  // (1) "Digital form complete" has no distinct form-completeness signal from the
  // separate Profile Completeness factor below, so it's read as Digital-sourced AND
  // all 4 profile fields filled. (2) PhoneIn/IEPL_Transfer aren't in the blueprint's
  // source-quality table at all — scored 0 rather than guessed into a tier.
  'SCORE-SOURCE-01': (lead) => ['BTL_Society', 'BTL_Corporate', 'Referral'].includes(lead.acquisitionSource),
  'SCORE-SOURCE-02': (lead) => ['BTL_School', 'WalkIn'].includes(lead.acquisitionSource),
  'SCORE-SOURCE-03': (lead, ctx) => String(lead.acquisitionSource || '').startsWith('Digital_') && ctx.profileFieldCount === 4,
  'SCORE-SOURCE-04': (lead, ctx) =>
    lead.acquisitionSource === 'Other' || (String(lead.acquisitionSource || '').startsWith('Digital_') && ctx.profileFieldCount < 4),

  'SCORE-PROFILE-01': (lead, ctx) => ctx.profileFieldCount === 4,
  'SCORE-PROFILE-02': (lead, ctx) => ctx.profileFieldCount === 2 || ctx.profileFieldCount === 3,

  'SCORE-ENGAGE-01': (lead, ctx) => ctx.hasMeeting,
  // Real gap, not fabricated: createFollowUp (leadController.js) never captures call
  // duration today — no UI field, not in createFollowUpSchema, never written to
  // ActivityLog.durationMinutes for a Call entry. This tier is written correctly against
  // the data model Chunk 12 added and will start firing the moment duration capture
  // exists; until then it can never be true and every Call falls through to 0 or, if a
  // WhatsApp entry also exists, SCORE-ENGAGE-03 below.
  'SCORE-ENGAGE-02': (lead, ctx) => !ctx.hasMeeting && ctx.hasLongCall,
  // Approximated as "any WhatsApp activity logged" — this app doesn't distinguish an
  // inbound reply from an outbound message in ActivityLog.
  'SCORE-ENGAGE-03': (lead, ctx) => !ctx.hasMeeting && !ctx.hasLongCall && ctx.hasWhatsApp,

  'SCORE-BUDGET-01': (lead) => !!String(lead.budgetRange || '').trim(),

  // Approximated as Parent_Mobile only — no data distinguishes "a parent meeting
  // happened" from any other logged meeting.
  'SCORE-PARENT-01': (lead) => !!String(lead.parentMobile || '').trim(),

  'SCORE-URGENCY-01': (lead, ctx) => ctx.intakeMonthsAway !== null && ctx.intakeMonthsAway >= 0 && ctx.intakeMonthsAway <= 6,
  'SCORE-URGENCY-02': (lead, ctx) => ctx.intakeMonthsAway !== null && ctx.intakeMonthsAway > 6 && ctx.intakeMonthsAway <= 12,

  'SCORE-DOCS-01': (lead, ctx) => ctx.hasReceivedOrVerifiedDoc,

  'SCORE-PENALTY-01': (lead) => lead.duplicateFlag === 'ALERT',
  // Only meaningful pre-engagement — matches the blueprint's own "in NEW / CONTACTED"
  // scoping; a lead further along the pipeline never carries this penalty regardless of
  // how stale its last activity is.
  'SCORE-PENALTY-02': (lead, ctx) =>
    ['NEW', 'CONTACTED'].includes(lead.status) && ctx.daysSinceLastActivity !== null && ctx.daysSinceLastActivity >= 7,
};

async function buildContext(lead) {
  const [activities, hasReceivedOrVerifiedDoc, lastActivity] = await Promise.all([
    ActivityLog.find({ entityType: 'Lead', entityId: lead._id }).select('activityType durationMinutes'),
    LeadDocument.exists({ lead: lead._id, deletedAt: null, status: { $in: ['Received', 'Verified'] } }),
    ActivityLog.findOne({ entityType: 'Lead', entityId: lead._id }).sort({ createdAt: -1 }).select('createdAt'),
  ]);

  const lastActivityAt = lastActivity?.createdAt || lead.createdAt || null;
  const daysSinceLastActivity = lastActivityAt ? (Date.now() - new Date(lastActivityAt).getTime()) / (1000 * 60 * 60 * 24) : null;

  return {
    profileFieldCount: countFilledProfileFields(lead),
    hasMeeting: activities.some((a) => a.activityType === 'Meeting'),
    hasLongCall: activities.some((a) => a.activityType === 'Call' && (a.durationMinutes || 0) > 10),
    hasWhatsApp: activities.some((a) => a.activityType === 'WhatsApp'),
    hasReceivedOrVerifiedDoc: !!hasReceivedOrVerifiedDoc,
    intakeMonthsAway: parseIntakeMonthsAway(lead.targetIntake),
    daysSinceLastActivity,
  };
}

function bandForScore(score) {
  if (score >= 80) return 'High';
  if (score >= 50) return 'Medium';
  return 'Low';
}

// Reads every active ScoringFactor row and evaluates it against `lead`'s real data.
// Returns a breakdown entry for EVERY factor, including ones that scored 0 — the
// acceptance bar is "explain exactly why", which needs the negative case visible too,
// not just what hit.
export async function computeLeadScore(lead) {
  const factors = await ScoringFactor.find({ active: true }).sort({ factorCode: 1 });
  const ctx = await buildContext(lead);

  const breakdown = factors.map((row) => {
    const evaluator = EVALUATORS[row.factorCode];
    // An unrecognized factorCode in the config is a data/config bug — fail closed
    // (score 0) rather than silently guessing, same convention as stageGate.js's
    // checkField for an unrecognized requiredFieldsToExit key.
    const matched = evaluator ? !!evaluator(lead, ctx) : false;
    return {
      factorCode: row.factorCode,
      factor: row.factor,
      condition: row.condition,
      pointsAwarded: matched ? row.points : 0,
      maxPoints: row.maxPoints,
    };
  });

  const positiveTotal = breakdown.filter((b) => b.pointsAwarded > 0).reduce((sum, b) => sum + b.pointsAwarded, 0);
  const penaltyTotal = breakdown.filter((b) => b.pointsAwarded < 0).reduce((sum, b) => sum + b.pointsAwarded, 0);
  // Positive factors cap at 100 before penalties apply (the blueprint's own note: "a
  // perfect lead scores 100 before penalties"), then penalties floor at 0.
  const score = Math.max(0, Math.min(100, positiveTotal) + penaltyTotal);

  return { score, band: bandForScore(score), breakdown };
}

// Wraps computeLeadScore with the actual write. Uses updateOne (not lead.save()) so
// this never re-triggers any future Lead-level save hook, and stays a plain data write
// independent of whatever in-memory lead state the caller has.
export async function recalculateAndSaveLeadScore(leadId) {
  const lead = await Lead.findById(leadId);
  if (!lead) return null;

  const { score, band, breakdown } = await computeLeadScore(lead);
  const changed = lead.leadScore !== score || lead.scoreBand !== band;

  await Lead.updateOne(
    { _id: leadId },
    { $set: { leadScore: score, scoreBand: band, scoreBreakdown: breakdown, scoreUpdatedAt: new Date() } }
  );

  return { leadId, score, band, changed };
}
