import mongoose from 'mongoose';

const followUpSchema = new mongoose.Schema(
  {
    lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true },
    counselor: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', required: true },
    type: { type: String, enum: ['call', 'email', 'note', 'meeting'], required: true },
    notes: { type: String, trim: true },
    nextFollowUpDate: { type: Date, default: null },
  },
  { timestamps: true }
);

followUpSchema.index({ lead: 1, createdAt: -1 });

export default mongoose.model('FollowUp', followUpSchema);
