import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePhone } from '../utils/normalizePhone.js';

test('normalizes common Indian mobile-number formats identically', () => {
  const expected = '9876543210';
  const inputs = [
    '9876543210',
    '+91 9876543210',
    '91 98765 43210',
    '+91-98765-43210',
    '09876543210',
    '091 9876543210',
    '(+91) 98765 43210',
  ];

  for (const input of inputs) {
    assert.equal(normalizePhone(input), expected, input);
  }
});

test('returns an empty string for an absent phone', () => {
  assert.equal(normalizePhone(), '');
  assert.equal(normalizePhone(null), '');
  assert.equal(normalizePhone(''), '');
});

test('does not guess at ambiguous international or malformed values', () => {
  assert.equal(normalizePhone('+1 415 555 2671'), '14155552671');
  assert.equal(normalizePhone('91 1234'), '911234');
  assert.equal(normalizePhone('123456789'), '123456789');
});

test('normalization is idempotent', () => {
  const normalized = normalizePhone('+91-98765-43210');
  assert.equal(normalizePhone(normalized), normalized);
});
