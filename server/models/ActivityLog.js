import mongoose from 'mongoose';

// 11_BLUEPRINT_DATA_MODEL.md "05_Activity_Log" / "ActivityLog" — immutable audit trail,
// every material change to a Lead (and, in this app, Application) writes one.
export const ActivityTypes = [
  'Created', 'Call', 'WhatsApp', 'Email', 'Meeting', 'StageChange', 'DocUpload',
  'DocVerified', 'Note', 'Merge', 'Alert', 'TaskComplete', 'Lost', 'Reopen',
  // Addendum, 2026-07-30: the LeadEditRequest ticket lifecycle (an Agent/Partner
  // requesting a correction on a lead they can't edit directly — see
  // leadEditRequestController.js and 11_BLUEPRINT_DATA_MODEL.md).
  'EditRequested', 'EditApproved', 'EditRejected',
];

const activityLogSchema = new mongoose.Schema(
  {
    entityType: { type: String, required: true, trim: true },
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true },
    // Kept alongside activityType rather than replaced by it — a free-text slug
    // ('followup_logged', 'unchurned', etc.) the frontend timeline already renders
    // human-readably; activityType is the blueprint's own closed taxonomy layered on
    // top, not a rename.
    action: { type: String, required: true, trim: true },
    activityType: { type: String, enum: ActivityTypes, required: true },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', default: null },
    // Free text, not a closed enum — 17_BLUEPRINT_REFERENCE_DATA.md gives these as
    // "e.g." examples, not a fixed list, and only populated where real data backs it
    // (never fabricated to fill the field).
    channel: { type: String, trim: true, default: null },
    subject: { type: String, trim: true, default: null },
    durationMinutes: { type: Number, default: null },
    outcome: { type: String, trim: true, default: null },
    nextActionSet: { type: String, trim: true, default: null },
    nextActionDateSet: { type: Date, default: null },
    // Snapshot, not a join — stays readable years later even if the lead's stage moves
    // on. Only meaningful for entityType 'Lead'.
    stageAtTime: { type: String, trim: true, default: null },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

activityLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });

// Immutable: no route in this app ever exposes an update/delete, and this is a second,
// schema-level guarantee against that changing by accident. Deletes are blocked
// outright. Updates are blocked except for re-pointing `entityId` alone — the one
// legitimate post-write mutation, used when a merge (mergeService.js) re-attributes a
// loser's history to the surviving lead. That's correcting attribution, not rewriting
// what happened, so it stays allowed; touching any other field is not.
function blockDelete() {
  throw new Error('ActivityLog records are immutable and cannot be deleted');
}
activityLogSchema.pre(['deleteOne', 'deleteMany', 'findOneAndDelete'], { document: false, query: true }, blockDelete);
activityLogSchema.pre('remove', { document: true, query: false }, blockDelete);

function guardUpdate(next) {
  const update = this.getUpdate() || {};
  const touched = new Set();
  for (const [key, value] of Object.entries(update)) {
    if (key.startsWith('$')) {
      for (const field of Object.keys(value || {})) touched.add(field);
    } else {
      touched.add(key);
    }
  }
  touched.delete('entityId');
  // Mongoose's own timestamps: true plugin auto-injects an updatedAt $set (and a
  // defensive createdAt $setOnInsert, in case this ever became an upsert) on every
  // update — neither is real content, and blocking them would break the legitimate
  // entityId re-point too.
  touched.delete('updatedAt');
  touched.delete('createdAt');
  if (touched.size > 0) {
    throw new Error(`ActivityLog records are immutable — cannot modify: ${[...touched].join(', ')}`);
  }
  next();
}
activityLogSchema.pre(['updateOne', 'updateMany', 'findOneAndUpdate'], { document: false, query: true }, guardUpdate);

export default mongoose.model('ActivityLog', activityLogSchema);
