import test from 'node:test';
import assert from 'node:assert/strict';
import { parseProgrammeFile } from '../utils/parseProgrammeFile.js';

const CSV = [
  'Record Code,Country,University Name,Degree Level,Course/Field,Intake,Tuition (INR approx),Min IELTS,Priority Deadline,Source URL,Status',
  'UK-LDN-001,United Kingdom,University of London,PG,Computer Science,2027 Fall,1800000,6.5,2027-06-01,https://example.com/apply,Open',
  ',,,,,,,,,,',
  'UK-LDN-002,United Kingdom,,PG,Computer Science,2027 Fall,,,,https://example.com/apply,Open',
  'UK-LDN-003,United Kingdom,University of Leeds,PG,Data Science,2027 Fall,1500000,6,2027-07-01,,',
].join('\n');

test('parses header aliases into the tracker\'s field names', () => {
  const { rows } = parseProgrammeFile(Buffer.from(CSV), 'universities.csv');
  const row = rows.find((r) => r.record_code === 'UK-LDN-001');
  assert.equal(row.university, 'University of London');
  assert.equal(row.degree_level, 'PG');
  assert.equal(row.course_field, 'Computer Science');
  assert.equal(row.intake_label, '2027 Fall');
});

test('skips a fully blank row without flagging it as an error', () => {
  const { rows, errors } = parseProgrammeFile(Buffer.from(CSV), 'universities.csv');
  assert.equal(rows.length, 2);
  assert.equal(errors.length, 1);
});

test('reports a missing required field as a row error, not a silent drop', () => {
  const { errors } = parseProgrammeFile(Buffer.from(CSV), 'universities.csv');
  const err = errors.find((e) => e.rowNumber === 4);
  assert.ok(err, 'expected an error for the row missing University Name');
  assert.match(err.message, /university/i);
});

test('coerces number and date fields, and defaults status to Open when omitted', () => {
  const { rows } = parseProgrammeFile(Buffer.from(CSV), 'universities.csv');
  const row = rows.find((r) => r.record_code === 'UK-LDN-003');
  assert.equal(row.tuition_inr_approx, 1500000);
  assert.equal(row.min_ielts, 6);
  assert.equal(row.priority_deadline, '2027-07-01');
  assert.equal(row.source_url, null);
  assert.equal(row.status, 'Open');
});
