import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { authOtpRateLimiter } from '../middleware/rateLimiter.js';
import {
  employeeLoginSchema,
  studentLoginSchema,
  studentRegisterSchema,
  agentPartnerSignupSchema,
  verifyStudentEmailSchema,
  resendStudentOtpSchema,
} from '../utils/validators/authValidators.js';
import {
  employeeLogin,
  studentLogin,
  studentRegister,
  verifyStudentEmail,
  resendStudentOtp,
  me,
  agentPartnerSignup,
} from '../controllers/authController.js';

const router = Router();

router.post('/employee/login', validate(employeeLoginSchema), asyncHandler(employeeLogin));
router.post('/agent-partner/signup', validate(agentPartnerSignupSchema), asyncHandler(agentPartnerSignup));
router.post('/student/login', validate(studentLoginSchema), asyncHandler(studentLogin));
router.post('/student/register', authOtpRateLimiter, validate(studentRegisterSchema), asyncHandler(studentRegister));
router.post(
  '/student/verify-email',
  authOtpRateLimiter,
  validate(verifyStudentEmailSchema),
  asyncHandler(verifyStudentEmail)
);
router.post('/student/resend-otp', authOtpRateLimiter, validate(resendStudentOtpSchema), asyncHandler(resendStudentOtp));
router.get('/me', requireAuth(), asyncHandler(me));

export default router;
