import mongoose from 'mongoose';

// Populated once the Exotel calling unit is built (see 02_ARCHITECTURE.md "Calling
// Integration"). Defined now alongside the other core models per the Unit 1 schema plan.
const callLogSchema = new mongoose.Schema(
  {
    lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true },
    counselor: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', required: true },
    exotelCallSid: { type: String, default: null },
    status: { type: String, trim: true },
    durationSeconds: { type: Number, default: 0 },
    recordingUrl: { type: String, default: null },
    startedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

callLogSchema.index({ lead: 1, createdAt: -1 });

export default mongoose.model('CallLog', callLogSchema);
