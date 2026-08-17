import mongoose from 'mongoose';

// Escalation Matrix (U14, Context/15_BLUEPRINT_ALERTS_ROLES.md lines 60-81). A distinct
// 8-row table from AlertRule's 10 ALT-xx rows — some triggers here share an underlying
// alertCode with an existing AlertRule (e.g. ESC-01 escalates ALT-04 after it's stayed
// open 2 days), others (student complaint, visa refusal, commission dispute, partner
// ownership dispute) have no detector anywhere in the app yet, so alertCode/windowHours
// stay null and decisionStatus stays 'pending' — same honesty pattern as AlertRule's own
// ALT-03/ALT-09 seed rows before their decisions were resolved.
const escalationRuleSchema = new mongoose.Schema(
  {
    triggerCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    label: { type: String, required: true, trim: true },
    // Maps to AlertRule.alertCode. Null means no detector exists yet for this trigger.
    alertCode: { type: String, default: null, trim: true, uppercase: true },
    firstOwnerRole: { type: String, default: '', trim: true },
    // Hours an alert must stay Open before escalating. Null when alertCode is null.
    windowHours: { type: Number, default: null },
    escalateToRole: { type: String, enum: ['head_sales_center', 'owner_board'], required: true },
    finalOwnerRole: { type: String, enum: ['head_sales_center', 'owner_board'], required: true },
    decisionStatus: { type: String, enum: ['confirmed', 'pending'], default: 'confirmed' },
    decisionNote: { type: String, default: '', trim: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('EscalationRule', escalationRuleSchema);
