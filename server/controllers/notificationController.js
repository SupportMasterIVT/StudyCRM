import Notification from '../models/Notification.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';

// Personal — every employee sees only their own notifications (route-level requireAuth
// only, no permission gate, unlike Alerts' canSeeAll gate).
export async function listNotifications(req, res) {
  const { unread } = req.query;
  const query = { recipient: req.user.id };
  if (unread === 'true') query.readAt = null;

  const notifications = await Notification.find(query).sort({ createdAt: -1 });
  return ok(res, { notifications });
}

export async function markRead(req, res, next) {
  const notification = await Notification.findOne({ _id: req.params.id, recipient: req.user.id });
  if (!notification) return next(new ApiError(404, 'Notification not found'));

  notification.readAt = new Date();
  await notification.save();
  return ok(res, { notification });
}

export async function markAllRead(req, res) {
  await Notification.updateMany(
    { recipient: req.user.id, readAt: null },
    { $set: { readAt: new Date() } }
  );
  return ok(res, { success: true });
}
