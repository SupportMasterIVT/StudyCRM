import mongoose from 'mongoose';

const leadCounterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    sequence: { type: Number, required: true, default: 0, min: 0 },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export default mongoose.model('LeadCounter', leadCounterSchema);
