import mongoose from 'mongoose';

// Written on EVERY duplicate check, including clean creates (12_BLUEPRINT_INTAKE_DUPLICATES.md
// "the match log"): the audit trail behind merge decisions, and proof a duplicate wasn't
// detectable at the time it was missed.
const duplicateMatchLogSchema = new mongoose.Schema(
  {
    incomingName: { type: String, trim: true, default: '' },
    incomingMobile: { type: String, trim: true, default: '' },
    incomingEmail: { type: String, trim: true, default: '' },
    tier: { type: String, enum: ['hard', 'soft', 'review', 'none'], required: true },
    // e.g. ['DUP-01', 'DUP-02'] — more than one rule can fire on the same check.
    rulesFired: [{ type: String, trim: true }],
    matchedLeadIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Lead' }],
    // The lead this check actually produced, if any (null for a hard-tier check, since
    // nothing gets created). Backfilled by the controller right after Lead.create() —
    // the check necessarily runs *before* creation, so the id isn't known yet at write
    // time. Lets the duplicate-review queue (Chunk 8) resolve a specific flagged lead
    // back to the log row that flagged it, without a fragile name/email heuristic.
    incomingLeadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', default: null },
    // Which intake channel ran this check (mirrors Lead.source values).
    channel: { type: String, trim: true, default: '' },
    actionTaken: { type: String, trim: true, default: '' },
    // Stay null while a soft/review match is open — queryable as a work queue
    // (Chunk 7). Set when a counsellor resolves it as "distinct people" or via merge.
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', default: null },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

duplicateMatchLogSchema.index({ tier: 1, resolvedAt: 1 });
duplicateMatchLogSchema.index({ matchedLeadIds: 1 });
duplicateMatchLogSchema.index({ incomingLeadId: 1 });

export default mongoose.model('DuplicateMatchLog', duplicateMatchLogSchema);
