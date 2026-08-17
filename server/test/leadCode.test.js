import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatLeadCode,
  getLeadCodeDateKey,
  parseLeadCode,
} from '../utils/leadCode.js';

test('formats lead codes with a four-digit minimum sequence', () => {
  assert.equal(formatLeadCode('SATW', '20260728', 1), 'SATW-20260728-0001');
  assert.equal(formatLeadCode('SATW', '20260728', 42), 'SATW-20260728-0042');
  assert.equal(formatLeadCode('SATW', '20260728', 10000), 'SATW-20260728-10000');
});

test('formats AGT/PRT lead codes for Agent/Partner-sourced leads', () => {
  assert.equal(formatLeadCode('AGT', '20260730', 1), 'AGT-20260730-0001');
  assert.equal(formatLeadCode('PRT', '20260730', 7), 'PRT-20260730-0007');
});

test('uses the Asia/Kolkata business date', () => {
  const beforeMidnightUtc = new Date('2026-07-27T20:00:00.000Z');
  assert.equal(getLeadCodeDateKey(beforeMidnightUtc), '20260728');
});

test('parses valid codes (including AGT/PRT) and rejects unrelated values', () => {
  assert.deepEqual(parseLeadCode('SATW-20260728-0042'), {
    prefix: 'SATW',
    dateKey: '20260728',
    sequence: 42,
  });
  assert.deepEqual(parseLeadCode('AGT-20260730-0001'), {
    prefix: 'AGT',
    dateKey: '20260730',
    sequence: 1,
  });
  assert.equal(parseLeadCode('lead-42'), null);
  assert.equal(parseLeadCode('XYZ-20260728-0001'), null);
  assert.equal(parseLeadCode(), null);
});

test('rejects invalid prefixes, date keys, and sequences', () => {
  assert.throws(() => formatLeadCode('XYZ', '20260728', 1), /prefix must be one of/);
  assert.throws(() => formatLeadCode('SATW', '2026-07-28', 1), /YYYYMMDD/);
  assert.throws(() => formatLeadCode('SATW', '20260728', 0), /positive integer/);
  assert.throws(() => formatLeadCode('SATW', '20260728', 1.5), /positive integer/);
});
