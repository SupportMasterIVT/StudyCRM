import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import Student from '../models/Student.js';
import { isMailerConfigured, sendMail } from '../config/mailer.js';

// Chunk 30a — every staff-facing intake channel (manual, CSV/Excel import, WordPress
// webhook) auto-provisions a Student portal login, same as student self-registration
// already does for itself (authController.studentRegister, untouched by this).
//
// Never throws — a provisioning failure (bad SMTP creds, a duplicate-key race between
// two simultaneous requests for the same email) must never break lead creation, the
// flow that always calls this. Unlike this codebase's usual fire-and-forget pattern
// for side effects (recalculateAndSaveLeadScore, notifyCounselor — both called without
// await), callers here DO await this: the Student row must reliably exist by the time
// the HTTP response returns, for the admin list and for live verification. The
// never-throws guarantee is what still keeps lead creation safe despite the await.
export async function provisionStudentForLead(lead) {
  try {
    const email = String(lead.email || '').trim().toLowerCase();
    if (!email) return { student: null, created: false };

    // Student.email's unique index isn't scoped to deletedAt, so an old soft-deleted
    // Lead's still-existing Student can collide with a brand new Lead sharing that
    // email — must reuse rather than error the whole lead-creation request.
    const existing = await Student.findOne({ email });
    if (existing) {
      if (!existing.lead) {
        existing.lead = lead._id;
        await existing.save();
      }
      return { student: existing, created: false };
    }

    const password = crypto.randomBytes(9).toString('base64url');
    const passwordHash = await bcrypt.hash(password, 10);
    const student = await Student.create({
      name: lead.name,
      email,
      passwordHash,
      lead: lead._id,
      // Not a self-registration -- a counsellor/webhook/import created this Lead, so
      // there's no "did a random person type in a fake email" risk to guard against.
      // Exempt from the OTP gate in authController.js#studentLogin.
      emailVerifiedAt: new Date(),
    });

    if (isMailerConfigured()) {
      try {
        await sendMail({
          to: email,
          subject: 'Your student portal account is ready',
          text: `Hi ${lead.name},\n\nA student portal account has been created for you.\n\nLogin email: ${email}\nPassword: ${password}\n\nUse these to log in to the student portal.`,
        });
      } catch (err) {
        console.error('[studentProvisioning] credentials email failed:', err);
      }
    }

    return { student, created: true };
  } catch (err) {
    console.error('[studentProvisioning] provisioning failed:', err);
    return { student: null, created: false };
  }
}
