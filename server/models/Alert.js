import mongoose from 'mongoose';

// Chunk 20 — fired alert instances, distinct from AlertRule (the config describing what
// each rule means). Only the five scheduled-sweep rules (ALT-03/04/05/06/09) ever write
// here — the synchronous ones (ALT-01/02/07/08/10) are enforced inline elsewhere
// (duplicate blocking, HRDA/Apostille gates, Lost-reason enforcement) and never needed a
// persisted record of their own.
const alertSchema = new mongoose.Schema(
  {
    alertCode: { type: String, required: true, trim: true, uppercase: true },
    entityType: { type: String, required: true, trim: true, default: 'Lead' },
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true },
    // Snapshotted from AlertRule at fire time, not joined — same "stays readable even
    // if config changes later" reasoning as ActivityLog.stageAtTime.
    severity: { type: String, enum: ['Critical', 'High', 'Medium', 'Low'], required: true },
    message: { type: String, required: true, trim: true },
    status: { type: String, enum: ['Open', 'Resolved'], default: 'Open' },
    resolvedAt: { type: Date, default: null },
    // null when a scheduled sweep auto-resolved it (the underlying condition cleared on
    // its own); set when a person clicked Resolve manually.
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', default: null },
    // Escalation Matrix (U14) — set by escalationSweep.js once an alert has stayed Open
    // past its EscalationRule window, or synchronously for the ALT-01 hard-duplicate case
    // (see duplicateEngine.js). 0 = not escalated, 1 = escalated (matrix only defines one
    // escalation hop per trigger today, not a chain).
    escalationLevel: { type: Number, default: 0 },
    escalatedTo: { type: String, trim: true, default: null },
    escalatedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// The idempotency guarantee ("re-run doesn't duplicate open alerts") is enforced by each
// job's own find-or-create logic against this index, not a uniqueness constraint here —
// a lead can have multiple *resolved* alerts of the same code over its lifetime (raised,
// resolved, raised again later), just never two simultaneously *Open* ones.
alertSchema.index({ alertCode: 1, entityId: 1, status: 1 });
alertSchema.index({ status: 1, severity: 1, createdAt: -1 });

export default mongoose.model('Alert', alertSchema);
