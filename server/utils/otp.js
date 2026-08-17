import crypto from 'crypto';
import bcrypt from 'bcryptjs';

// crypto.randomInt, not Math.random -- a verification code is a security control, not
// cosmetic, so it needs a real random source. Zero-padded so it's always exactly 6
// digits (randomInt could otherwise return e.g. 42 for a low value).
export function generateOtp() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}

// Same bcrypt already used for passwords elsewhere in this codebase -- never store the
// code in plaintext, same reasoning as a password.
export function hashOtp(code) {
  return bcrypt.hash(code, 10);
}

export function verifyOtpHash(code, hash) {
  return bcrypt.compare(code, hash);
}
