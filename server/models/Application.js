import mongoose from 'mongoose';

const checklistItemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    status: { type: String, enum: ['pending', 'received', 'submitted'], default: 'pending' },
  },
  { _id: false }
);

const applicationSchema = new mongoose.Schema(
  {
    lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true },
    counselor: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', default: null },
    destinationCountry: { type: String, trim: true },
    targetUniversity: { type: String, trim: true },
    targetCourse: { type: String, trim: true },
    intake: { type: String, trim: true },
    documentChecklist: [checklistItemSchema],
    status: {
      type: String,
      // 16_BLUEPRINT_MODULES.md "University applications" — the blueprint's own
      // 11-value workflow. 'not_started' describes the absence of an Application row
      // (same as before this chunk); a row only exists once someone has actually
      // started one, so the default below is 'draft', not 'not_started'.
      enum: [
        'not_started',
        'draft',
        'submitted',
        'under_review',
        'offer_conditional',
        'offer_unconditional',
        'accepted',
        'deposit_paid',
        'cas_i20_coe_issued',
        'rejected',
        'withdrawn',
      ],
      default: 'draft',
    },
    applicationRef: { type: String, trim: true, default: '' },
    offerType: { type: String, enum: ['Conditional', 'Unconditional', null], default: null },
    offerDate: { type: Date, default: null },
    offerDeadline: { type: Date, default: null },
    depositPaid: { type: Boolean, default: false },
    depositAmount: { type: Number, default: null },
    depositDate: { type: Date, default: null },
    casI20CoeRef: { type: String, trim: true, default: '' },
    casI20CoeDate: { type: Date, default: null },
    // The "chosen application" the blueprint refers to repeatedly but never gave its
    // own field (16_BLUEPRINT_MODULES.md: "A proper boolean... is needed for
    // ACCEPT_DEPOSIT to be gate-enforceable"). At most one true per lead, enforced in
    // applicationController.updateApplication.
    isChosen: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

applicationSchema.index({ lead: 1 });

export default mongoose.model('Application', applicationSchema);
