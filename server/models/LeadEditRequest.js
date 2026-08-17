import mongoose from 'mongoose';

// Addendum, 2026-07-30 (11_BLUEPRINT_DATA_MODEL.md "LeadEditRequest") — the ticket
// workflow that lets an Agent/Partner request a correction to a lead they created,
// since neither role can edit a lead directly (leadController.js blocks it outright).
//
// Deliberately a narrow allowlist, not "any Lead field" — status/assignedTo/pipeline/
// consent/financial fields must never be reachable through this ticket, only the same
// kind of contact/profile corrections a counsellor would otherwise fix by hand.
export const EDITABLE_LEAD_FIELDS = [
  'name', 'email', 'phone', 'altPhone', 'altEmail',
  'city', 'areaSociety', 'state', 'dob', 'gender',
  'targetCountry1', 'additionalTargetCountries', 'targetIntake', 'targetCourseLevel', 'targetField', 'budgetRange',
  'parentName', 'parentMobile', 'parentEmail',
];

const leadEditRequestSchema = new mongoose.Schema(
  {
    lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', required: true },
    // Field -> proposed value, restricted to EDITABLE_LEAD_FIELDS at the validator and
    // re-checked again at approval time (never trust that the stored request is still
    // a safe shape by the time an admin acts on it).
    requestedChanges: { type: mongoose.Schema.Types.Mixed, required: true },
    reason: { type: String, trim: true, default: '' },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', default: null },
    reviewedAt: { type: Date, default: null },
    reviewNotes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

leadEditRequestSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model('LeadEditRequest', leadEditRequestSchema);
