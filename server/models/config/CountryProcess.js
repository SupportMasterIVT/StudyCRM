import mongoose from 'mongoose';

const countryStepSchema = new mongoose.Schema(
  {
    order: { type: Number, required: true },
    name: { type: String, required: true, trim: true },
    stageLink: { type: String, required: true, trim: true, uppercase: true },
    mandatory: { type: Boolean, default: true },
    notes: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const countryProcessSchema = new mongoose.Schema(
  {
    country: { type: String, required: true, unique: true, trim: true },
    region: { type: String, default: '', trim: true },
    visaType: { type: String, default: '', trim: true },
    hrdaRequirement: { type: String, enum: ['Yes', 'No', 'Sometimes'], required: true },
    apostilleRequirement: { type: String, enum: ['Yes', 'No', 'Sometimes'], required: true },
    steps: [countryStepSchema],
    decisionStatus: { type: String, enum: ['confirmed', 'pending'], default: 'confirmed' },
    decisionNote: { type: String, default: '', trim: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('CountryProcess', countryProcessSchema);
