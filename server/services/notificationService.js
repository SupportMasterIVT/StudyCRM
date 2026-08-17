import Counselor from '../models/Counselor.js';
import Notification from '../models/Notification.js';
import { isMailerConfigured, sendMail } from '../config/mailer.js';

// Chunk 21 (partial) — the one centralized dispatch point for Assignment/Escalation
// notifications. Never throws upward: a notification failure (bad SMTP creds, network
// blip) must not break lead creation/update/reassignment, the flows that call this.
export async function notifyCounselor(counselorId, { type, title, body, entityType = 'Lead', entityId = null }) {
  if (!counselorId) return null;

  let notification;
  try {
    notification = await Notification.create({
      recipient: counselorId,
      type,
      title,
      body,
      entityType,
      entityId,
      channel: ['in_app'],
    });
  } catch (err) {
    console.error('[notifications] failed to write in-app notification:', err);
    return null;
  }

  if (!isMailerConfigured()) return notification;

  try {
    const counselor = await Counselor.findById(counselorId).select('email');
    if (!counselor?.email) return notification;
    await sendMail({ to: counselor.email, subject: title, text: body });
    notification.channel.push('email');
    notification.emailStatus = 'sent';
    await notification.save();
  } catch (err) {
    console.error('[notifications] email send failed:', err);
    notification.channel.push('email');
    notification.emailStatus = 'failed';
    notification.emailError = err.message || 'Unknown error';
    await notification.save();
  }

  return notification;
}

export async function notifyRole(role, { type, title, body, entityType = 'Lead', entityId = null }) {
  const counselors = await Counselor.find({ role, isActive: true, deletedAt: null }).select('_id');
  return Promise.all(
    counselors.map((c) => notifyCounselor(c._id, { type, title, body, entityType, entityId }))
  );
}
