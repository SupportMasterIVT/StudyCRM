import { verifyToken } from '../utils/jwt.js';
import { PERMISSION_FLAGS } from '../utils/rolePermissions.js';
import { ApiError } from './errorHandler.js';

// allowedTypes restricts a route to 'employee', 'student', or both.
export function requireAuth(allowedTypes = ['employee', 'student']) {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return next(new ApiError(401, 'Missing authorization token'));

    let payload;
    try {
      payload = verifyToken(token);
    } catch {
      return next(new ApiError(401, 'Invalid or expired token'));
    }

    if (!allowedTypes.includes(payload.type)) {
      return next(new ApiError(403, 'Not authorized for this resource'));
    }

    req.user = { id: payload.sub, role: payload.role, type: payload.type, isTrainee: !!payload.isTrainee };
    for (const flag of PERMISSION_FLAGS) req.user[flag] = !!payload[flag];
    next();
  };
}

// Kept for the rare case a route legitimately needs a specific role name rather than a
// permission (e.g. distinguishing agent/partner signup handling). Prefer requirePermission
// for anything that's actually an access-control gate — see rolePermissions.js.
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ApiError(403, 'Not authorized for this resource'));
    }
    next();
  };
}

export function requirePermission(...flags) {
  return (req, res, next) => {
    if (!req.user || !flags.every((flag) => req.user[flag])) {
      return next(new ApiError(403, 'Not authorized for this resource'));
    }
    next();
  };
}
