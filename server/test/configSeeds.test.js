import test from 'node:test';
import assert from 'node:assert/strict';
import { pipelineStages } from '../seed/pipelineStages.js';
import { countryProcesses } from '../seed/countryProcesses.js';
import { documentRequirements } from '../seed/documentRequirements.js';
import { alertRules } from '../seed/alertRules.js';
import { escalationRules } from '../seed/escalationRules.js';
import { scoringFactors } from '../seed/scoringFactors.js';
import { commTemplates } from '../seed/commTemplates.js';
import { commissionRates } from '../seed/commissionRates.js';

function assertUnique(rows, key) {
  const values = rows.map((row) => row[key]);
  assert.equal(new Set(values).size, values.length, `${key} values must be unique`);
}

test('contains the complete blueprint configuration sets', () => {
  assert.equal(pipelineStages.length, 16);
  assert.equal(countryProcesses.length, 7);
  // The source table says "28" and originally contained 29 individually coded rows;
  // Chunk 16 (2026-07-31, Shardul's decision C) retired 5 of them (DOC-DE-03/04,
  // DOC-AE-02/03, DOC-IE-02) as literal duplicates of DOC-GEN-02 with a country-specific
  // attestation value now resolved dynamically instead of a separate row — see
  // documentRequirements.js's own comments.
  assert.equal(documentRequirements.length, 24);
  assert.equal(alertRules.length, 10);
  assert.equal(escalationRules.length, 8);
  assert.equal(scoringFactors.length, 16);
  assert.equal(commTemplates.length, 8);
  assert.equal(commissionRates.length, 3);
  assert.deepEqual(commissionRates.map((row) => row.payeeType), ['Agent', 'Partner', 'Counsellor']);
  assert.ok(commissionRates.every((row) => row.decisionStatus === 'pending' && row.rateValue === null));
});

test('all configuration natural keys are unique', () => {
  assertUnique(pipelineStages, 'code');
  assertUnique(countryProcesses, 'country');
  assertUnique(documentRequirements, 'documentCode');
  assertUnique(alertRules, 'alertCode');
  assertUnique(escalationRules, 'triggerCode');
  assertUnique(scoringFactors, 'factorCode');
  assertUnique(commTemplates, 'templateCode');
  assertUnique(commissionRates, 'payeeType');
});

test('pipeline stages have contiguous ordering and valid next-stage references', () => {
  assert.deepEqual(pipelineStages.map((row) => row.order), Array.from({ length: 16 }, (_, i) => i + 1));
  const codes = new Set(pipelineStages.map((row) => row.code));
  for (const row of pipelineStages) {
    for (const next of row.allowedNextStages) assert.ok(codes.has(next), `${row.code} -> ${next}`);
  }
});

test('country steps reference configured pipeline stages', () => {
  const codes = new Set(pipelineStages.map((row) => row.code));
  for (const country of countryProcesses) {
    country.steps.forEach((step, index) => {
      assert.equal(step.order, index + 1);
      assert.ok(codes.has(step.stageLink), `${country.country}: ${step.stageLink}`);
    });
  }
});

// Chunk 15 (2026-07-31): USA/UAE's country-process decisions (Q6/Q7) were resolved —
// see 18_BLUEPRINT_BUILD_PLAN.md's "Resolved decisions" — so they moved from the
// "still pending" list to the "explicitly confirmed" one below. DocumentRequirement's
// Often/Conditional/Country-dep rows and ALT-09 remain genuinely unresolved (Chunk 16
// and Chunk 20's job respectively), so they stay in this test as the still-pending case.
test('resolved blueprint rules are explicit', () => {
  assert.equal(countryProcesses.find((row) => row.country === 'USA').decisionStatus, 'confirmed');
  assert.equal(countryProcesses.find((row) => row.country === 'UAE').decisionStatus, 'confirmed');
});

test('unresolved blueprint rules are explicit', () => {
  assert.ok(documentRequirements.filter((row) => row.decisionStatus === 'pending').length > 0);
  assert.equal(alertRules.find((row) => row.alertCode === 'ALT-09').decisionStatus, 'pending');
});

// U14 — of the 8 escalation-matrix triggers, only 4 (ESC-01..04) have a real signal
// anywhere in the app to escalate from; the other 4 (student complaint, visa refusal,
// commission dispute, partner ownership dispute) have no detector model anywhere —
// seeded pending, not faked. See Context/18_BLUEPRINT_BUILD_PLAN.md's U14 note.
test('escalation rules: confirmed rows reference a real alert code, pending rows do not', () => {
  const alertCodes = new Set(alertRules.map((row) => row.alertCode));
  for (const rule of escalationRules) {
    if (rule.decisionStatus === 'confirmed') {
      assert.ok(rule.alertCode, `${rule.triggerCode} is confirmed but has no alertCode`);
      assert.ok(alertCodes.has(rule.alertCode), `${rule.triggerCode} references unknown alertCode ${rule.alertCode}`);
      assert.equal(typeof rule.windowHours, 'number', `${rule.triggerCode} is confirmed but has no windowHours`);
    } else {
      assert.equal(rule.alertCode, null, `${rule.triggerCode} is pending but has an alertCode`);
      assert.ok(rule.decisionNote, `${rule.triggerCode} is pending but has no decisionNote`);
    }
  }
  assert.equal(escalationRules.filter((row) => row.decisionStatus === 'confirmed').length, 4);
});
