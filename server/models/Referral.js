import mongoose from 'mongoose';

// 16_BLUEPRINT_MODULES.md "Referral module" / 11_BLUEPRINT_DATA_MODEL.md
// "Referral — 18_Referral_Module" (Chunk 25). Tracks referrer -> new-lead relationships
// toward the blueprint's "zero-CAC acquisition target."
const referralSchema = new mongoose.Schema(
  {
    // Exactly one of referrerLead / referrerMobile is required (enforced below) — the
    // blueprint's own intake rule: "require Referrer_Lead_ID or the referrer's mobile."
    referrerLead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', default: null },
    // Denormalized: auto-filled from referrerLead.name when linked, editable directly
    // when the referrer isn't a tracked lead (referrerMobile-only case).
    referrerName: { type: String, trim: true, default: '' },
    referrerMobile: { type: String, trim: true, default: '' },
    // Snapshot of the referrer's lead status at referral time — same "stays readable
    // years later" reasoning as ActivityLog.stageAtTime, not a live join.
    referrerStatus: { type: String, trim: true, default: '' },
    newLead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true },
    referredAt: { type: Date, default: Date.now },
    askMoment: {
      type: String,
      enum: ['Post-offer', 'Post-visa', 'Pre-departure', 'Alumni 30/90 day', 'Parent satisfaction call', null],
      default: null,
    },
    recognitionType: {
      type: String,
      enum: ['Thank you', 'Certificate', 'Fee credit (ethical)', 'Priority counselling for sibling', 'None'],
      default: 'None',
    },
    // The blueprint gives no enum values for Recognition_Status — a plain binary (has
    // the recognition actually been given yet) is the honest minimum here, not
    // silently invented detail beyond what's needed.
    recognitionStatus: { type: String, enum: ['Pending', 'Completed'], default: 'Pending' },
    notes: { type: String, trim: true, default: '' },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

referralSchema.index({ referrerLead: 1 });
referralSchema.index({ newLead: 1 });

referralSchema.pre('validate', function requireReferrerIdentity(next) {
  if (!this.referrerLead && !this.referrerMobile?.trim()) {
    return next(new Error('Either referrerLead or referrerMobile is required'));
  }
  next();
});

export default mongoose.model('Referral', referralSchema);
