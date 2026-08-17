import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOtp, hashOtp, verifyOtpHash } from '../utils/otp.js';

test('generateOtp produces a 6-digit numeric string', () => {
  for (let i = 0; i < 20; i += 1) {
    const code = generateOtp();
    assert.equal(code.length, 6);
    assert.match(code, /^\d{6}$/);
  }
});

test('hashOtp/verifyOtpHash round-trip correctly', async () => {
  const code = generateOtp();
  const hash = await hashOtp(code);
  assert.equal(await verifyOtpHash(code, hash), true);
});

test('verifyOtpHash rejects a wrong code', async () => {
  const hash = await hashOtp('123456');
  assert.equal(await verifyOtpHash('654321', hash), false);
});
