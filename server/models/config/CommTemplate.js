import mongoose from 'mongoose';

const commTemplateSchema = new mongoose.Schema(
  {
    templateCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    channel: { type: String, required: true, trim: true },
    stage: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    whenToUse: { type: String, required: true, trim: true },
    body: { type: String, default: '', trim: true },
    variables: [{ type: String, trim: true }],
    subject: { type: String, default: '', trim: true },
    requiresMarketingConsent: { type: Boolean, default: false },
    decisionStatus: { type: String, enum: ['confirmed', 'pending'], default: 'confirmed' },
    decisionNote: { type: String, default: '', trim: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('CommTemplate', commTemplateSchema);
