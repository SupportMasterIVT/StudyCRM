import mongoose from 'mongoose';

// 11_BLUEPRINT_DATA_MODEL.md "TestScore — 20_Test_Scores" (Chunk 27).
const testScoreSchema = new mongoose.Schema(
  {
    lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true },
    // Blueprint's own "etc." — Other is the honest catch-all, same convention as
    // Lead.acquisitionSource's own Other value.
    testType: { type: String, enum: ['IELTS', 'TOEFL', 'PTE', 'Duolingo', 'GRE', 'GMAT', 'SAT', 'Other'], required: true },
    overall: { type: Number, default: null },
    // Only meaningful for IELTS/TOEFL/PTE/Duolingo-shaped tests — harmlessly unused for
    // GRE/GMAT/SAT, same "additive, not forced" pattern as LeadDocument's attestation
    // fields not applying to every document type.
    listening: { type: Number, default: null },
    reading: { type: Number, default: null },
    writing: { type: Number, default: null },
    speaking: { type: Number, default: null },
    testDate: { type: Date, default: null },
    // Not auto-computed from a hardcoded "N years after testDate" rule — real validity
    // varies by test (IELTS/TOEFL/Duolingo ~2 years, GRE/GMAT ~5, SAT effectively
    // open-ended for admissions) and the blueprint's own text only hedges "typically."
    // Freely editable, like every other date field in this app.
    validUntil: { type: Date, default: null },
    trfRef: { type: String, trim: true, default: '' },
    // Expired is derived by the nightly testScoreExpirySweep job from validUntil, not
    // meant to be set by hand (18_BLUEPRINT_BUILD_PLAN.md's own explicit instruction) —
    // not schema-restricted from manual correction, just not how it's normally reached.
    status: {
      type: String,
      enum: ['Planned', 'Booked', 'Appeared', 'Valid', 'Expired', 'Retake Needed'],
      default: 'Planned',
    },
    notes: { type: String, trim: true, default: '' },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

testScoreSchema.index({ lead: 1 });
testScoreSchema.index({ status: 1, validUntil: 1 });

export default mongoose.model('TestScore', testScoreSchema);
