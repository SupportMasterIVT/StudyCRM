import mongoose from 'mongoose';

// Chunk 35 — a single document tracking the polling job's progress. Deliberately one
// document, not one per poll run: this doesn't need history, just "where did we leave
// off" and basic failure visibility, same minimal-footprint spirit as LeadCounter.
const mxChatCursorSchema = new mongoose.Schema(
  {
    lastProcessedAt: { type: Date, default: null },
    lastRunAt: { type: Date, default: null },
    lastError: { type: String, default: null },
    // Belt-and-suspenders alongside lastProcessedAt: a session's capturedAt is pinned to
    // its *first* message, so a still-open (or merely slow-to-be-superseded) session can
    // keep matching `?since=<lastProcessedAt>` on every poll forever — MxChat's own
    // filter matches on message activity within the session, not "session started after
    // this". Recording every session id we've already turned into a lead-intake attempt
    // means a session can never trigger a second one, regardless of what the timestamp
    // filter does. Capped (see mxchatPoll.js) so this document doesn't grow unbounded.
    processedSessionIds: { type: [String], default: [] },
  },
  { timestamps: true }
);

export default mongoose.model('MxChatCursor', mxChatCursorSchema);
