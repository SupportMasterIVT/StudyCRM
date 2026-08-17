import TestScore from '../models/TestScore.js';
import { parseBudgetRange } from '../utils/parseBudgetRange.js';

// Chunk 36b/36d — shapes a Lead's profile exactly for the tracker's own MatchRequest
// schema (app/schemas.py in the studyatw_tracker project). Shared by the external-facing
// GET /api/webhooks/tracker/leads/:leadCode/match-profile (36b, the tracker pulls this)
// and the internal GET /api/leads/:id/tracker-matches (36d, the CRM calls the tracker's
// /match with this) — one implementation, so the two can't drift on field mapping.
export async function buildMatchProfile(lead) {
  const latestIelts = await TestScore.findOne({ lead: lead._id, testType: 'IELTS', deletedAt: null })
    .sort({ testDate: -1, createdAt: -1 });

  return {
    country: lead.targetCountry1 || null,
    degree_level: lead.targetCourseLevel || null,
    field_contains: lead.targetField || null,
    intake_year: lead.targetIntake || null,
    ielts: latestIelts?.overall ?? null,
    budget_inr: parseBudgetRange(lead.budgetRange),
  };
}
