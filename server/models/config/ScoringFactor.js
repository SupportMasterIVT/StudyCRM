import mongoose from 'mongoose';

const scoringFactorSchema = new mongoose.Schema(
  {
    factorCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    factor: { type: String, required: true, trim: true },
    condition: { type: String, required: true, trim: true },
    points: { type: Number, required: true },
    maxPoints: { type: Number, default: null },
    evaluationMode: { type: String, enum: ['event', 'scheduled'], default: 'event' },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('ScoringFactor', scoringFactorSchema);
