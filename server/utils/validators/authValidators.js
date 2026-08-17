import { z } from 'zod';

export const employeeLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const studentLoginSchema = employeeLoginSchema;

// Addendum, 2026-07-30 — self-service Agent/Partner signup. Account starts
// `pending_approval` (set in the controller, not accepted from the client); an admin
// approves before the account can log in.
export const agentPartnerSignupSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
  phone: z.string().trim().optional(),
  role: z.enum(['agent', 'partner']),
  orgName: z.string().trim().min(1, 'Organization/business name is required'),
});

export const studentRegisterSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
  phone: z.string().trim().optional(),
  interests: z.array(z.string().trim()).optional(),
  // A student registering is providing their own data directly, so consent is captured
  // unambiguously here — registration itself is rejected without it, not just the
  // lead-creation side effect (18_BLUEPRINT_BUILD_PLAN.md U0's resolved decision).
  consentDataProcessing: z.literal(true, {
    errorMap: () => ({ message: 'Data-processing consent is required to register' }),
  }),
  // 2026-08-07 — made mandatory (user decision, previously optional/default false).
  // Enforced here, not just in the form's `required` attribute, since this is a
  // public self-registration endpoint — a direct API call should be blocked too,
  // not only discouraged in the UI.
  consentMarketing: z.literal(true, {
    errorMap: () => ({ message: 'Marketing consent is required to register' }),
  }),
});

export const verifyStudentEmailSchema = z.object({
  email: z.string().email(),
  code: z.string().length(6, 'Enter the 6-digit code'),
});

export const resendStudentOtpSchema = z.object({
  email: z.string().email(),
});
