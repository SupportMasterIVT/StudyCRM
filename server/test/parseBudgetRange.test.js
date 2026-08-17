import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBudgetRange } from '../utils/parseBudgetRange.js';

// Real Lead.budgetRange samples pulled from the live database before writing the parser.
test('parses real production samples as lakhs', () => {
  assert.equal(parseBudgetRange('50 lakh'), 5000000);
  assert.equal(parseBudgetRange('40'), 4000000);
  assert.equal(parseBudgetRange('50 lakhs'), 5000000);
  assert.equal(parseBudgetRange('30 Lakh'), 3000000);
  assert.equal(parseBudgetRange('50lakhs'), 5000000);
});

test('takes the upper bound of a range', () => {
  assert.equal(parseBudgetRange('10-20 Lakhs'), 2000000);
  assert.equal(parseBudgetRange('10 to 20 lakhs'), 2000000);
});

test('treats crore as a distinct, larger unit', () => {
  assert.equal(parseBudgetRange('1.5 crore'), 15000000);
  assert.equal(parseBudgetRange('2 cr'), 20000000);
});

test('returns null rather than guessing when no number is present', () => {
  assert.equal(parseBudgetRange(''), null);
  assert.equal(parseBudgetRange(null), null);
  assert.equal(parseBudgetRange(undefined), null);
  assert.equal(parseBudgetRange('flexible'), null);
  assert.equal(parseBudgetRange('as per requirement'), null);
});
