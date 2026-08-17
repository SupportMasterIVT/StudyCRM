import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { PERMISSION_FLAGS } from './rolePermissions.js';

// `type` distinguishes the employee and student login systems inside one shared JWT
// mechanism — a student token must never authorize an employee-only route or vice versa.
// `isTrainee` and the permission flags ride along the same way `role` does — claims
// baked in at login rather than a DB lookup on every request. Same staleness tradeoff:
// a promoted/demoted or re-permissioned counselor sees the change on next login, not
// mid-session. `permissions` is omitted entirely for student tokens (no flags passed).
export function signToken({ id, role, type, isTrainee, permissions }) {
  const payload = { sub: id, role, type, isTrainee: !!isTrainee };
  if (permissions) {
    for (const flag of PERMISSION_FLAGS) payload[flag] = !!permissions[flag];
  }
  return jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

export function verifyToken(token) {
  return jwt.verify(token, env.jwtSecret);
}
