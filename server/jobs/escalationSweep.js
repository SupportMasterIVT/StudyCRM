import Alert from '../models/Alert.js';
import Lead from '../models/Lead.js';
import EscalationRule from '../models/config/EscalationRule.js';
import { notifyRole } from '../services/notificationService.js';

const ROLE_LABELS = { head_sales_center: 'Head of Sales Center', owner_board: 'Owner/Board' };

// Escalation Matrix (U14) — one generic sweep driven entirely by EscalationRule config,
// no per-code branching. Only rules with decisionStatus: 'confirmed' and an alertCode
// are considered; the four rows with no detector (ESC-05..08) are documentation-only.
// ESC-04 (ALT-01, duplicate hard match) is excluded here — it's a synchronous block that
// never persists an Alert row, handled directly in duplicateEngine.js instead.
export async function escalationSweep() {
  const rules = await EscalationRule.find({ decisionStatus: 'confirmed', alertCode: { $ne: null }, active: true });

  let escalated = 0;
  for (const rule of rules) {
    const cutoff = new Date(Date.now() - rule.windowHours * 60 * 60 * 1000);
    const candidates = await Alert.find({
      alertCode: rule.alertCode,
      status: 'Open',
      escalationLevel: 0,
      createdAt: { $lte: cutoff },
    });

    for (const alert of candidates) {
      // eslint-disable-next-line no-await-in-loop -- sweep job, sequential is fine at this scale
      const lead = alert.entityType === 'Lead' ? await Lead.findById(alert.entityId).select('name leadCode') : null;
      alert.escalationLevel = 1;
      alert.escalatedTo = rule.escalateToRole;
      alert.escalatedAt = new Date();
      // eslint-disable-next-line no-await-in-loop -- sweep job, sequential is fine at this scale
      await alert.save();

      // eslint-disable-next-line no-await-in-loop -- sweep job, sequential is fine at this scale
      await notifyRole(rule.escalateToRole, {
        type: 'Escalation',
        title: `Escalated: ${rule.label}`,
        body: lead
          ? `${alert.message} — ${lead.name} (${lead.leadCode}), escalated to ${ROLE_LABELS[rule.escalateToRole]}`
          : `${alert.message} — escalated to ${ROLE_LABELS[rule.escalateToRole]}`,
        entityType: alert.entityType,
        entityId: alert.entityId,
      });
      escalated += 1;
    }
  }

  return { escalated };
}
