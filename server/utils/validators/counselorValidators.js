import { z } from 'zod';
import { EMPLOYEE_ROLES } from '../rolePermissions.js';

// Addendum, 2026-07-30: 'agent'/'partner' let an admin create one of these accounts
// directly (bypassing self-service signup) — created this way, it's `active`
// immediately (Counselor.js's schema default), not `pending_approval`. Chunk 13
// extended the role enum to the full 7-role blueprint set; permission flags are
// derived automatically from `role` (Counselor.js's pre-save hook), not set here.
export const createCounselorSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().trim().optional(),
  password: z.string().min(8),
  role: z.enum(EMPLOYEE_ROLES).default('counsellor'),
  isTrainee: z.boolean().optional(),
  orgName: z.string().trim().optional(),
});

// Chunk 14 — name/phone/email added for admin-managed profile editing (no self-service
// page; only Counselor Management can edit another employee's profile fields).
export const updateCounselorSchema = z
  .object({
    name: z.string().min(1).optional(),
    email: z.string().email().optional(),
    phone: z.string().trim().optional(),
    role: z.enum(EMPLOYEE_ROLES).optional(),
    isTrainee: z.boolean().optional(),
    isActive: z.boolean().optional(),
    orgName: z.string().trim().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'No fields to update' });

export const reassignLeadsSchema = z.object({
  toCounselorId: z.string().min(1),
});
