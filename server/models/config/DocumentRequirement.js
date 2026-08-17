import mongoose from 'mongoose';

const documentRequirementSchema = new mongoose.Schema(
  {
    documentCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    country: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    requiredAtStage: { type: String, required: true, trim: true, uppercase: true },
    mandatory: {
      type: String,
      enum: ['Yes', 'No', 'Often', 'Conditional'],
      required: true,
    },
    hrdaRequirement: {
      type: String,
      enum: ['Yes', 'No', 'Country-dep'],
      default: 'No',
    },
    apostilleRequirement: {
      type: String,
      enum: ['Yes', 'No', 'Country-dep'],
      default: 'No',
    },
    notes: { type: String, default: '', trim: true },
    decisionStatus: { type: String, enum: ['confirmed', 'pending'], default: 'confirmed' },
    decisionNote: { type: String, default: '', trim: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('DocumentRequirement', documentRequirementSchema);
