import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import PipelineStage from '../models/config/PipelineStage.js';
import CountryProcess from '../models/config/CountryProcess.js';
import DocumentRequirement from '../models/config/DocumentRequirement.js';
import AlertRule from '../models/config/AlertRule.js';
import EscalationRule from '../models/config/EscalationRule.js';
import ScoringFactor from '../models/config/ScoringFactor.js';
import CommTemplate from '../models/config/CommTemplate.js';
import CommissionRate from '../models/config/CommissionRate.js';
import { pipelineStages } from '../seed/pipelineStages.js';
import { countryProcesses } from '../seed/countryProcesses.js';
import { documentRequirements } from '../seed/documentRequirements.js';
import { alertRules } from '../seed/alertRules.js';
import { escalationRules } from '../seed/escalationRules.js';
import { scoringFactors } from '../seed/scoringFactors.js';
import { commTemplates } from '../seed/commTemplates.js';
import { commissionRates } from '../seed/commissionRates.js';

const applyChanges = process.argv.includes('--apply');
const sets = [
  ['Pipeline stages', PipelineStage, 'code', pipelineStages],
  ['Country processes', CountryProcess, 'country', countryProcesses],
  ['Document requirements', DocumentRequirement, 'documentCode', documentRequirements],
  ['Alert rules', AlertRule, 'alertCode', alertRules],
  ['Escalation rules', EscalationRule, 'triggerCode', escalationRules],
  ['Scoring factors', ScoringFactor, 'factorCode', scoringFactors],
  ['Communication templates', CommTemplate, 'templateCode', commTemplates],
  ['Commission rates', CommissionRate, 'payeeType', commissionRates],
];

function comparable(value) {
  const plain = typeof value?.toObject === 'function' ? value.toObject() : value;
  const { _id, createdAt, updatedAt, __v, ...rest } = plain || {};
  return JSON.stringify(rest);
}

try {
  await connectDB();
  console.log(`Mode: ${applyChanges ? 'APPLY' : 'PREVIEW'}`);

  for (const [label, Model, key, rows] of sets) {
    const keys = rows.map((row) => row[key]);
    const existing = await Model.find({ [key]: { $in: keys } }).lean();
    const existingByKey = new Map(existing.map((row) => [row[key], row]));
    let inserted = 0;
    let updated = 0;
    let unchanged = 0;

    for (const row of rows) {
      const current = existingByKey.get(row[key]);
      if (!current) inserted += 1;
      else {
        const normalizedCurrent = { ...current, ...row };
        if (comparable(normalizedCurrent) === comparable({ ...current, ...row })) {
          // Compare only fields owned by the seed, allowing DB defaults and future fields.
          const changed = Object.entries(row).some(([field, value]) =>
            JSON.stringify(current[field]) !== JSON.stringify(value)
          );
          if (changed) updated += 1;
          else unchanged += 1;
        }
      }
    }

    const obsolete = await Model.countDocuments({ [key]: { $nin: keys } });
    console.log(`${label}: ${rows.length} seed | ${inserted} insert | ${updated} update | ${unchanged} unchanged | ${obsolete} retained obsolete`);

    if (applyChanges) {
      for (const row of rows) {
        await Model.updateOne({ [key]: row[key] }, { $set: row }, { upsert: true, runValidators: true });
      }
    }
  }

  console.log(applyChanges
    ? '\nConfiguration upsert complete. No rows were deleted.'
    : '\nNo changes written. Rerun with --apply to upsert configuration.');
} catch (error) {
  console.error('Configuration seed failed:', error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
