import mongoose from 'mongoose';

const commissionRateSchema = new mongoose.Schema(
  {
    payeeType: { type: String, enum: ['Agent', 'Partner', 'Counsellor'], required: true },
    tier: { type: String, trim: true, default: 'Standard' },
    triggerEvent: { type: String, trim: true, default: '[TBD]' },
    rateType: { type: String, enum: ['Percentage', 'Fixed_INR', 'Points', 'TBD'], default: 'TBD' },
    rateValue: { type: Number, default: null },
    payoutTiming: { type: String, trim: true, default: '[TBD]' },
    effectiveFrom: { type: Date, required: true },
    effectiveTo: { type: Date, default: null },
    decisionStatus: { type: String, enum: ['pending', 'confirmed'], default: 'pending' },
    notes: { type: String, trim: true, default: '' },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

commissionRateSchema.index({ payeeType: 1, effectiveFrom: -1 });
commissionRateSchema.index({ payeeType: 1, tier: 1, effectiveFrom: 1 }, { unique: true });

export default mongoose.model('CommissionRate', commissionRateSchema);
