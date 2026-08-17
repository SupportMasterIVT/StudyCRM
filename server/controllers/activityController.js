import ActivityLog from '../models/ActivityLog.js';
import Lead from '../models/Lead.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';

// Two modes:
//  - General feed (no entityType/entityId): powers the dashboard "Recent Activity" —
//    a canSeeAll role sees everything, everyone else sees only activity they personally
//    performed.
//  - Entity-scoped (?entityType=Lead&entityId=X): powers a single lead's timeline —
//    once access to that lead is confirmed, returns ALL activity on it regardless of
//    who performed it, since a counselor needs to see a manager's actions on their own
//    lead too.
export async function listActivity(req, res, next) {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
  const { entityType, entityId } = req.query;

  if (entityType && entityId) {
    if (entityType === 'Lead') {
      const leadQuery = { _id: entityId, deletedAt: null };
      if (!req.user.canSeeAll) leadQuery.assignedTo = req.user.id;
      const lead = await Lead.findOne(leadQuery);
      if (!lead) return next(new ApiError(404, 'Lead not found'));
    } else if (!req.user.canSeeAll) {
      return next(new ApiError(403, 'Not authorized for this resource'));
    }

    const activity = await ActivityLog.find({ entityType, entityId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('performedBy', 'name');
    return ok(res, { activity });
  }

  const query = req.user.canSeeAll ? {} : { performedBy: req.user.id };
  const activity = await ActivityLog.find(query)
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('performedBy', 'name');

  return ok(res, { activity });
}
