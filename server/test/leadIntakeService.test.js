import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDegreeLabel } from '../services/leadIntakeService.js';

test('maps the enquiry form\'s real degree option labels to the Lead enum', () => {
  assert.equal(normalizeDegreeLabel("Bachelor's / UG"), 'UG');
  assert.equal(normalizeDegreeLabel("Master's / PG"), 'PG');
  assert.equal(normalizeDegreeLabel('PhD'), 'PhD');
});

test('is case-insensitive and tolerant of label variations', () => {
  assert.equal(normalizeDegreeLabel('bachelor of science'), 'UG');
  assert.equal(normalizeDegreeLabel('MASTERS DEGREE'), 'PG');
  assert.equal(normalizeDegreeLabel('doctorate'), 'PhD');
  assert.equal(normalizeDegreeLabel('Diploma in Engineering'), 'Diploma');
  assert.equal(normalizeDegreeLabel('foundation year'), 'Foundation');
});

test('maps an unrecognized non-empty label to Other rather than dropping it silently', () => {
  assert.equal(normalizeDegreeLabel('Certificate Course'), 'Other');
});

test('leaves an empty or missing label unmapped (undefined), not fabricated', () => {
  assert.equal(normalizeDegreeLabel(''), undefined);
  assert.equal(normalizeDegreeLabel(undefined), undefined);
  assert.equal(normalizeDegreeLabel(null), undefined);
});
