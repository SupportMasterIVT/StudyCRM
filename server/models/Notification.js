import mongoose from 'mongoose';

// Chunk 21 (partial) — in-app + email notifications, Assignment and Escalation only.
// One row per recipient per event (a bulk reassignment writes one summary row per
// affected counselor, not one per lead — see counselorController.js#reassignLeads).
const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', required: true },
    type: { type: String, enum: ['Assignment', 'Escalation'], required: true },
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true, trim: true },
    entityType: { type: String, default: 'Lead', trim: true },
    entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    // Channels actually attempted for this notification, not just "configured."
    channel: [{ type: String, enum: ['in_app', 'email'] }],
    emailStatus: { type: String, enum: ['not_applicable', 'sent', 'failed'], default: 'not_applicable' },
    emailError: { type: String, default: '' },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

notificationSchema.index({ recipient: 1, readAt: 1, createdAt: -1 });

export default mongoose.model('Notification', notificationSchema);
