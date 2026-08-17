import mongoose from 'mongoose';

const pipelineStageSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    order: { type: Number, required: true, min: 1 },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    allowedNextStages: [{ type: String, trim: true, uppercase: true }],
    requiredFieldsToExit: [{ type: String, trim: true }],
    requiredDocsToExit: [{ type: String, trim: true }],
    maxDays: { type: Number, default: 0, min: 0 },
    slaAlertDays: { type: Number, default: 0, min: 0 },
    ownerRole: { type: String, default: '', trim: true },
    terminal: { type: Boolean, default: false },
    decisionStatus: { type: String, enum: ['confirmed', 'pending'], default: 'confirmed' },
    decisionNote: { type: String, default: '', trim: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

pipelineStageSchema.index({ order: 1 }, { unique: true });
export default mongoose.model('PipelineStage', pipelineStageSchema);
