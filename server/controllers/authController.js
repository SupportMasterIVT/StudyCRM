import bcrypt from 'bcryptjs';
import Counselor from '../models/Counselor.js';
import Student from '../models/Student.js';
import Lead from '../models/Lead.js';
import ActivityLog from '../models/ActivityLog.js';
import { signToken } from '../utils/jwt.js';
import { PERMISSION_FLAGS } from '../utils/rolePermissions.js';
import { normalizePhone } from '../utils/dedupKey.js';
import { PRIVACY_NOTICE_VERSION } from '../config/consent.js';
import { checkAndLogDuplicate, duplicateFieldsFromResult, linkDuplicateLog } from '../services/duplicateEngine.js';
import { generateOtp, hashOtp, verifyOtpHash } from '../utils/otp.js';
import { isMailerConfigured, sendMail } from '../config/mailer.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';

const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

async function issueOtp(student) {
  const code = generateOtp();
  student.emailOtpHash = await hashOtp(code);
  student.emailOtpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MS);
  student.emailOtpAttempts = 0;
  student.emailOtpLastSentAt = new Date();
  await student.save();
  try {
    await sendMail({
      to: student.email,
      subject: 'Verify your email — StudyATW',
      text: `Your verification code is ${code}. It expires in 10 minutes.`,
    });
  } catch (err) {
    // Postmark's own error text (e.g. "recipient marked inactive/hard-bounced") is an
    // internal implementation detail, not something to show a student directly.
    console.error('[auth] verification email failed:', err.message);
    throw new ApiError(502, 'Could not send the verification email. Check the address is correct and try again.');
  }
}

export async function employeeLogin(req, res, next) {
  const { email, password } = req.body;
  const counselor = await Counselor.findOne({ email, deletedAt: null });
  if (!counselor || !counselor.isActive) {
    return next(new ApiError(401, 'Invalid email or password'));
  }
  const matches = await bcrypt.compare(password, counselor.passwordHash);
  if (!matches) return next(new ApiError(401, 'Invalid email or password'));

  // Checked only *after* the password matches — an account-status message must never
  // be learnable by an unauthenticated guess (addendum, 2026-07-30: self-service
  // Agent/Partner signups start `pending_approval`, see 15_BLUEPRINT_ALERTS_ROLES.md).
  if (counselor.accountStatus === 'pending_approval') {
    return next(new ApiError(403, 'Your account is awaiting admin approval'));
  }
  if (counselor.accountStatus === 'rejected' || counselor.accountStatus === 'suspended') {
    return next(new ApiError(403, 'Your account is not active. Contact an administrator.'));
  }

  const permissions = {};
  for (const flag of PERMISSION_FLAGS) permissions[flag] = counselor[flag];

  const token = signToken({
    id: counselor._id,
    role: counselor.role,
    type: 'employee',
    isTrainee: counselor.isTrainee,
    permissions,
  });
  return ok(res, {
    token,
    user: {
      id: counselor._id,
      name: counselor.name,
      email: counselor.email,
      role: counselor.role,
      isTrainee: counselor.isTrainee,
      orgName: counselor.orgName,
      ...permissions,
    },
  });
}

// Self-service Agent/Partner signup (addendum, 2026-07-30) — the only role in this app
// that isn't admin-created. Starts `pending_approval`; employeeLogin above refuses to
// issue a token until an admin approves it (counselorController.approveAccount).
export async function agentPartnerSignup(req, res, next) {
  const { name, email, password, phone, role, orgName } = req.body;

  const existing = await Counselor.findOne({ email });
  if (existing) return next(new ApiError(409, 'An account with this email already exists'));

  const passwordHash = await bcrypt.hash(password, 10);
  const counselor = await Counselor.create({
    name,
    email,
    phone,
    passwordHash,
    role,
    orgName,
    accountStatus: 'pending_approval',
  });

  const { passwordHash: _omit, ...safe } = counselor.toObject();
  return ok(
    res,
    {
      account: safe,
      message: 'Signup received. An admin will review and approve your account before you can log in.',
    },
    201
  );
}

export async function studentLogin(req, res, next) {
  const { email, password } = req.body;
  const student = await Student.findOne({ email, deletedAt: null });
  if (!student || !student.isActive) {
    return next(new ApiError(401, 'Invalid email or password'));
  }
  const matches = await bcrypt.compare(password, student.passwordHash);
  if (!matches) return next(new ApiError(401, 'Invalid email or password'));

  // Checked only *after* the password matches, same reasoning/placement as
  // employeeLogin's accountStatus gate above -- verification state must never be
  // learnable by an unauthenticated guess.
  if (!student.emailVerifiedAt) {
    return next(
      new ApiError(403, 'Please verify your email before logging in', {
        code: 'EMAIL_NOT_VERIFIED',
        email: student.email,
      })
    );
  }

  const token = signToken({ id: student._id, role: 'student', type: 'student' });
  return ok(res, {
    token,
    user: { id: student._id, name: student.name, email: student.email },
  });
}

// A student's first registration is also a lead-ingestion event (01_PROJECT_OVERVIEW.md
// #2): it must create a Lead at the `new` stage with source `student_portal_signup`,
// same as any WordPress-form lead, so a counselor picks it up in their queue.
export async function studentRegister(req, res, next) {
  const { name, email, password, phone, interests, consentDataProcessing, consentMarketing } = req.body;

  // Hard block, same convention documentController.js#uploadDocument uses for a
  // missing Cloudinary config -- never create a self-registered account that can't
  // actually be verified.
  if (!isMailerConfigured()) {
    return next(new ApiError(503, 'Email verification is not configured'));
  }

  const existing = await Student.findOne({ email });
  if (existing) return next(new ApiError(409, 'An account with this email already exists'));

  const passwordHash = await bcrypt.hash(password, 10);
  const student = await Student.create({ name, email, passwordHash, phone, interests });

  const duplicateCheck = await checkAndLogDuplicate({ name, email, phone }, 'student_portal_signup');
  let lead = duplicateCheck.tier === 'hard' ? duplicateCheck.matches[0].lead : null;
  if (!lead) {
    lead = await Lead.create({
      name,
      email,
      phone,
      normalizedPhone: normalizePhone(phone),
      source: 'student_portal_signup',
      status: 'NEW',
      consentDataProcessing,
      consentMarketing,
      consentChannel: 'student_portal_signup',
      privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
      consentCapturedAt: new Date(),
      ...duplicateFieldsFromResult(duplicateCheck),
    });
    await linkDuplicateLog(duplicateCheck.logId, lead._id);
    await ActivityLog.create({
      entityType: 'Lead',
      entityId: lead._id,
      action: 'created',
      activityType: 'Created',
      channel: 'student_portal_signup',
      stageAtTime: 'NEW',
      meta: { source: 'student_portal_signup' },
    });
  }

  student.lead = lead._id;
  await student.save();

  // No token issued here -- registration used to log the student straight in, but now
  // waits on verifyStudentEmail below. issueOtp's own student.save() covers the
  // `lead` field just set above too.
  await issueOtp(student);
  return ok(res, { verificationRequired: true, email: student.email }, 201);
}

// Second half of registration -- confirms the emailed code, then completes what
// studentRegister used to do immediately (issues the token, logs them in).
export async function verifyStudentEmail(req, res, next) {
  const { email, code } = req.body;
  const student = await Student.findOne({ email, deletedAt: null });
  if (!student) return next(new ApiError(404, 'Account not found'));

  // Idempotent -- a page refresh or double-submit after an already-successful verify
  // shouldn't dead-end the student, just re-issue a token.
  if (student.emailVerifiedAt) {
    const token = signToken({ id: student._id, role: 'student', type: 'student' });
    return ok(res, { token, user: { id: student._id, name: student.name, email: student.email } });
  }

  if (!student.emailOtpHash || !student.emailOtpExpiresAt || student.emailOtpExpiresAt < new Date()) {
    return next(new ApiError(400, 'Code expired or not requested. Request a new one.'));
  }
  if (student.emailOtpAttempts >= OTP_MAX_ATTEMPTS) {
    return next(new ApiError(400, 'Too many incorrect attempts. Request a new code.'));
  }

  const matches = await verifyOtpHash(code, student.emailOtpHash);
  if (!matches) {
    student.emailOtpAttempts += 1;
    await student.save();
    return next(new ApiError(400, 'Incorrect code'));
  }

  student.emailVerifiedAt = new Date();
  student.emailOtpHash = null;
  student.emailOtpExpiresAt = null;
  student.emailOtpAttempts = 0;
  await student.save();

  const token = signToken({ id: student._id, role: 'student', type: 'student' });
  return ok(res, { token, user: { id: student._id, name: student.name, email: student.email } });
}

export async function resendStudentOtp(req, res, next) {
  if (!isMailerConfigured()) {
    return next(new ApiError(503, 'Email verification is not configured'));
  }

  const { email } = req.body;
  const student = await Student.findOne({ email, deletedAt: null });
  if (!student) return next(new ApiError(404, 'Account not found'));

  if (student.emailVerifiedAt) {
    return ok(res, { alreadyVerified: true, email: student.email });
  }
  if (student.emailOtpLastSentAt && Date.now() - student.emailOtpLastSentAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
    return next(new ApiError(429, 'Please wait a minute before requesting another code'));
  }

  await issueOtp(student);
  return ok(res, { email: student.email });
}

export async function me(req, res, next) {
  if (req.user.type === 'employee') {
    const counselor = await Counselor.findById(req.user.id).select('-passwordHash');
    if (!counselor) return next(new ApiError(404, 'User not found'));
    return ok(res, { type: 'employee', user: counselor });
  }
  const student = await Student.findById(req.user.id).select('-passwordHash');
  if (!student) return next(new ApiError(404, 'User not found'));
  return ok(res, { type: 'student', user: student });
}
