import TestScore from '../models/TestScore.js';

// TESTSCORE-SWEEP — daily. 18_BLUEPRINT_BUILD_PLAN.md's own explicit instruction:
// "Expired must be derived from Valid_Until via a nightly sweep, not set manually — a
// score valid at shortlist can expire before the visa is filed and nobody will
// remember to update it." Same idempotent find-and-update shape as Chunk 20's alert
// jobs / Chunk 24's SCORE-SWEEP.
export async function testScoreExpirySweep() {
  const result = await TestScore.updateMany(
    { status: 'Valid', validUntil: { $ne: null, $lt: new Date() }, deletedAt: null },
    { $set: { status: 'Expired' } }
  );
  return { expired: result.modifiedCount };
}
