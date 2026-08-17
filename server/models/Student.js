import mongoose from 'mongoose';

const studentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    phone: { type: String, trim: true },
    interests: [{ type: String, trim: true }],
    lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead' },
    isActive: { type: Boolean, default: true },
    deletedAt: { type: Date, default: null },
    // Email OTP verification (self-registration only -- lead-provisioned accounts are
    // stamped verified at creation in studentProvisioning.js, they didn't self-signup).
    // null emailVerifiedAt = login blocked, see authController.js#studentLogin.
    emailVerifiedAt: { type: Date, default: null },
    emailOtpHash: { type: String, default: null },
    emailOtpExpiresAt: { type: Date, default: null },
    emailOtpAttempts: { type: Number, default: 0 },
    emailOtpLastSentAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model('Student', studentSchema);
