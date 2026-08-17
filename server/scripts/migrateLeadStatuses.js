// Migrates Lead.status from the original 6-status pipeline to the 16-stage blueprint
// pipeline (13_BLUEPRINT_PIPELINE_GATES.md), per the 2026-07-29 product decisions:
//   - 16-stage pipeline replaces the 6-status one outright
//   - No on-hold/nurture stage — matches the blueprint exactly
//   - qualified -> PROFILED, application_started -> APPLICATION (both "Inferred"
//     confidence per the doc, explicitly approved rather than assumed)
//   - Historic `lost` leads with no Lost_Reason get a placeholder, not left invalid
//
// Safe default (no writes):
//   node scripts/migrateLeadStatuses.js
//
// Apply reviewed updates (also writes a rollback backup file before touching data):
//   node scripts/migrateLeadStatuses.js --apply
//
// Undo a previous --apply run:
//   node scripts/migrateLeadStatuses.js --rollback migration-backups/<file>.json
//
// Idempotent — leads already on a new-style (uppercase) status are left untouched, so
// re-running after a partial apply (e.g. one lead failed validation) is safe: already
// -migrated leads are skipped and only the remaining ones are retried.
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Lead, { LeadStatuses } from '../models/Lead.js';
import { getExitReadiness } from '../services/stageGate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKUP_DIR = path.join(__dirname, 'migration-backups');

const STATUS_MAP = {
  new: 'NEW',
  contacted: 'CONTACTED',
  qualified: 'PROFILED',
  application_started: 'APPLICATION',
  enrolled: 'ENROLLED',
  lost: 'LOST',
  merged: 'MERGED',
};

const PLACEHOLDER_LOST_REASON = 'Migrated — reason not recorded';

const applyChanges = process.argv.includes('--apply');
const rollbackIndex = process.argv.indexOf('--rollback');
const rollbackFile = rollbackIndex !== -1 ? process.argv[rollbackIndex + 1] : null;

function displayLead(lead) {
  return `${lead._id} | ${lead.leadCode || '(no code)'} | ${lead.name} | ${lead.status}`;
}

async function runRollback(filePath) {
  const resolved = path.isAbsolute(filePath) ? filePath : path.join(__dirname, filePath);
  const raw = await fs.readFile(resolved, 'utf-8');
  const backup = JSON.parse(raw);

  console.log(`Mode: ${applyChanges ? 'APPLY' : 'DRY RUN'}`);
  console.log(`Rolling back ${backup.entries.length} lead(s) from ${resolved} (backup taken ${backup.takenAt})`);

  let reverted = 0;
  let skipped = 0;

  for (const entry of backup.entries) {
    // eslint-disable-next-line no-await-in-loop -- small one-time script, sequential is fine
    const current = await Lead.findById(entry._id).select('_id status');
    if (!current || current.status !== entry.toStatus) {
      // Lead has moved on since the migration (or no longer exists) — do not stomp on
      // whatever happened after; leave it alone and flag it for manual review.
      skipped += 1;
      console.log(`  SKIP (status changed since migration): ${entry.leadCode} | ${entry.name}`);
      continue;
    }

    console.log(`  ${applyChanges ? 'REVERT' : 'WOULD REVERT'}: ${entry.leadCode} | ${entry.name} | ${entry.toStatus} -> ${entry.fromStatus}`);
    if (!applyChanges) continue;

    // eslint-disable-next-line no-await-in-loop
    await Lead.updateOne(
      { _id: entry._id },
      entry.lostReasonBackfilled && entry.previousLostReason == null
        ? { $set: { status: entry.fromStatus }, $unset: { lostReason: '' } }
        : { $set: { status: entry.fromStatus, lostReason: entry.previousLostReason } }
    );
    reverted += 1;
  }

  if (!applyChanges) {
    console.log(`\nNo changes written. Review the report, then rerun with --apply added.`);
  } else {
    console.log(`\nReverted: ${reverted}. Skipped (changed since migration): ${skipped}.`);
  }
}

async function reportMissingStageData(leads) {
  console.log('\n--- Missing-stage-data report (readiness to exit current stage) ---');
  let notReadyCount = 0;

  for (const lead of leads) {
    // eslint-disable-next-line no-await-in-loop -- small one-time script, sequential is fine
    const readiness = await getExitReadiness(lead);
    if (readiness.ready) continue;
    notReadyCount += 1;
    const missing = readiness.failures.map((f) => `${f.item} (${f.status})`).join(', ');
    console.log(`  ${displayLead(lead)} — missing: ${missing}`);
  }

  console.log(
    `\n${notReadyCount} of ${leads.length} lead(s) are on a valid stage but not yet ready to exit it. ` +
      'This is expected for migrated leads (e.g. a migrated PROFILED lead missing budgetRange) — it ' +
      'surfaces real data gaps, not a migration bug. Nothing is blocked; these leads just need their ' +
      "profile filled in before they can advance past their current stage."
  );
}

try {
  await connectDB();

  if (rollbackFile) {
    await runRollback(rollbackFile);
  } else {
    // Full documents (not projected) — the missing-stage-data report needs every field
    // the gate might check (targetCountry1, budgetRange, assignedTo, etc.).
    const leads = await Lead.find({}).lean();

    const updates = [];
    const backupEntries = [];
    const alreadyMigrated = [];
    const unmapped = [];
    let backfilledReasons = 0;

    for (const lead of leads) {
      if (LeadStatuses.includes(lead.status)) {
        alreadyMigrated.push(lead);
        continue;
      }

      const newStatus = STATUS_MAP[lead.status];
      if (!newStatus) {
        unmapped.push(lead);
        continue;
      }

      const set = { status: newStatus };
      const lostReasonBackfilled = newStatus === 'LOST' && !lead.lostReason?.trim();
      if (lostReasonBackfilled) {
        set.lostReason = PLACEHOLDER_LOST_REASON;
        backfilledReasons += 1;
      }

      updates.push({ updateOne: { filter: { _id: lead._id }, update: { $set: set } } });
      backupEntries.push({
        _id: lead._id,
        leadCode: lead.leadCode || null,
        name: lead.name,
        fromStatus: lead.status,
        toStatus: newStatus,
        lostReasonBackfilled,
        previousLostReason: lead.lostReason ?? null,
      });

      // In-memory projection of the post-migration state, so the missing-stage-data
      // report below reflects the lead's *new* stage, not its pre-migration one.
      Object.assign(lead, set);
    }

    console.log(`Mode: ${applyChanges ? 'APPLY' : 'DRY RUN'}`);
    console.log(`Leads scanned: ${leads.length}`);
    console.log(`Already on new-style status: ${alreadyMigrated.length}`);
    console.log(`Leads to migrate: ${updates.length}`);
    console.log(`Lost_Reason placeholders to backfill: ${backfilledReasons}`);
    console.log(`Unmapped status values (needs manual review): ${unmapped.length}`);

    for (const lead of unmapped) console.log(`  UNMAPPED: ${displayLead(lead)}`);

    if (!applyChanges) {
      console.log('\nNo changes written. Review the report, then rerun with --apply.');
      await reportMissingStageData(leads.filter((l) => LeadStatuses.includes(l.status)));
    } else if (updates.length === 0) {
      console.log('\nNo updates were necessary.');
      await reportMissingStageData(leads.filter((l) => LeadStatuses.includes(l.status)));
    } else {
      await fs.mkdir(BACKUP_DIR, { recursive: true });
      const backupPath = path.join(
        BACKUP_DIR,
        `${new Date().toISOString().replace(/[:.]/g, '-')}-lead-status-migration.json`
      );
      await fs.writeFile(
        backupPath,
        JSON.stringify({ takenAt: new Date().toISOString(), entries: backupEntries }, null, 2)
      );
      console.log(`\nRollback backup written: ${backupPath}`);

      try {
        const result = await Lead.bulkWrite(updates, { ordered: false });
        console.log(`Migrated leads: ${result.modifiedCount}`);
        console.log('No leads were merged or deleted.');
      } catch (bulkError) {
        // ordered:false means non-failing ops still applied — report what succeeded so
        // a rerun (idempotent on already-migrated leads) can safely retry only the rest.
        const modified = bulkError.result?.modifiedCount ?? bulkError.result?.result?.nModified ?? 0;
        console.error(`\nSome updates failed (${modified} succeeded). Rerun after fixing the cause below:`);
        for (const writeError of bulkError.writeErrors || []) {
          console.error(`  index ${writeError.index}: ${writeError.errmsg}`);
        }
      }

      await reportMissingStageData(leads.filter((l) => LeadStatuses.includes(l.status)));
    }
  }
} catch (error) {
  console.error('Lead status migration failed:', error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
