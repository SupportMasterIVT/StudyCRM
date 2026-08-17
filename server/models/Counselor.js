import mongoose from 'mongoose';
import { EMPLOYEE_ROLES, permissionsForRole } from '../utils/rolePermissions.js';

const counselorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    passwordHash: { type: String, required: true },
    // Chunk 13 — blueprint's 7-role/6-flag permission model (11_BLUEPRINT_DATA_MODEL.md,
    // 15_BLUEPRINT_ALERTS_ROLES.md), replacing the old flat 4-value enum. Roles are named
    // presets over the permission flags below, not an access-control mechanism on their
    // own — always gate behavior on a flag (`canSeeAll`, etc.), never on the role string.
    role: { type: String, enum: EMPLOYEE_ROLES, default: 'counsellor', required: true },
    canIntake: { type: Boolean, default: true },
    canOwnLeads: { type: Boolean, default: true },
    canChangeStage: { type: Boolean, default: true },
    canMerge: { type: Boolean, default: false },
    canSeeAll: { type: Boolean, default: false },
    canEditConfig: { type: Boolean, default: false },
    isTrainee: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    // Only meaningful for self-service `agent`/`partner` signups — every admin-created
    // account (counselor/admin, or an agent/partner an admin creates directly) starts
    // `active`. A `pending_approval` account cannot log in (see authController.js).
    accountStatus: {
      type: String,
      enum: ['pending_approval', 'active', 'rejected', 'suspended'],
      default: 'active',
    },
    // The agent's/partner's business name (e.g. the coaching centre's name), captured on
    // the self-service signup form. Not applicable to staff roles.
    orgName: { type: String, trim: true, default: '' },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', default: null },
    approvedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Flags are derived from the role preset, not independently set by callers — this is
// the one place that translates a role assignment into its permission flags, so a
// `role` change (creation, edit, or migration backfill) can never leave stale flags
// behind. Per-flag overrides independent of role are Chunk 14's job, not this one.
counselorSchema.pre('save', function applyRolePermissions(next) {
  if (this.isNew || this.isModified('role')) {
    Object.assign(this, permissionsForRole(this.role));
  }
  next();
});

export default mongoose.model('Counselor', counselorSchema);
