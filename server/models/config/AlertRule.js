import mongoose from 'mongoose';

const alertRuleSchema = new mongoose.Schema(
  {
    alertCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    type: { type: String, required: true, trim: true },
    condition: { type: String, required: true, trim: true },
    severity: { type: String, enum: ['Critical', 'High', 'Medium', 'Low'], required: true },
    notify: [{ type: String, trim: true }],
    autoAction: { type: String, default: '', trim: true },
    mechanism: { type: String, enum: ['synchronous', 'scheduled', 'queue'], required: true },
    cadence: { type: String, default: '', trim: true },
    decisionStatus: { type: String, enum: ['confirmed', 'pending'], default: 'confirmed' },
    decisionNote: { type: String, default: '', trim: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('AlertRule', alertRuleSchema);
