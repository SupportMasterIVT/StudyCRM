import mongoose from 'mongoose';

const STATUSES = ['Not Required', 'Pending', 'Completed'];

// Chunk 16 — the document's own lifecycle (has it been uploaded, checked, accepted?),
// independent of its HRDA/Apostille attestation progress above. `NotRequired` here
// means "was a real requirement instance, no longer relevant after a country change"
// (leadDocumentEngine.js), never applied to an ad hoc (non-requirement-linked) upload.
const LIFECYCLE_STATUSES = ['Pending', 'Received', 'Verified', 'Rejected', 'Waived', 'NotRequired'];

// Confidential per-lead paperwork (marksheets, apostilled certificates, etc.) —
// deliberately separate from the shared Document model, which is outbound marketing
// material (brochures) visible to students. This is inbound, employee-only, and each
// document tracks its own Apostille/HRDA progress independently rather than a single
// lead-level flag, since a lead can hold several documents in different states at once.
const leadDocumentSchema = new mongoose.Schema(
  {
    lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true },
    // Chunk 16 — set when this row was generated from a DocumentRequirement (a real
    // checklist item for the lead's country); null for a freeform ad hoc upload (e.g.
    // extra supporting paperwork not on any checklist), a distinction the pre-existing
    // freeform flow still needs to keep working.
    documentRequirement: { type: mongoose.Schema.Types.ObjectId, ref: 'DocumentRequirement', default: null },
    name: { type: String, required: true, trim: true },
    // No file yet for a just-generated Pending requirement instance — a real upload is
    // what fills these in and moves status to Received.
    fileUrl: { type: String, default: '' },
    fileKey: { type: String, default: '' },
    // Cloudinary's detected format (e.g. "pdf") — the upload public_id has no extension,
    // so this is what a download link needs to build a usable filename.
    fileFormat: { type: String, trim: true, default: '' },
    status: { type: String, enum: LIFECYCLE_STATUSES, default: 'Pending' },
    apostilleStatus: { type: String, enum: STATUSES, default: 'Not Required' },
    hrdaStatus: { type: String, enum: STATUSES, default: 'Not Required' },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', default: null },
    verifiedAt: { type: Date, default: null },
    rejectionReason: { type: String, trim: true, default: '' },
    // Waiver authority restricted to canEditConfig roles at the controller level (Q15,
    // 18_BLUEPRINT_BUILD_PLAN.md) — recorded here so "who approved skipping this
    // requirement" survives independent of the ActivityLog entry.
    waivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', default: null },
    waivedAt: { type: Date, default: null },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

leadDocumentSchema.index({ lead: 1, deletedAt: 1 });

export const LeadDocumentStatuses = STATUSES;
export const LeadDocumentLifecycleStatuses = LIFECYCLE_STATUSES;
export default mongoose.model('LeadDocument', leadDocumentSchema);
