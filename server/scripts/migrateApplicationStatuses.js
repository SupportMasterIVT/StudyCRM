// Migrates Application.status from the old 5-value enum
// (in_progress/submitted/offer_received/enrolled/rejected) to the blueprint's 11-value
// workflow (Chunk 22, 16_BLUEPRINT_MODULES.md "University applications"):
//   - 'in_progress'    -> 'draft'
//   - 'submitted'      -> 'submitted' (unchanged)
//   - 'offer_received' -> 'offer_unconditional' (old data can't distinguish
//                          conditional/unconditional — documented assumption, not a
//                          silent guess; review any migrated row's Offer_Type manually
//                          if the original offer was actually conditional)
//   - 'enrolled'        -> 'cas_i20_coe_issued' (closest terminal-ish state under the
//                          new enum — "Enrolled" is a Lead-level pipeline stage, not an
//                          Application status, in the blueprint's own model)
//   - 'rejected'        -> 'rejected' (unchanged)
//
// Safe default (no writes):
//   node scripts/migrateApplicationStatuses.js
//
// Apply reviewed updates (also writes a rollback backup file before touching data):
//   node scripts/migrateApplicationStatuses.js --apply
//
// Undo a previous --apply run:
//   node scripts/migrateApplicationStatuses.js --rollback migration-backups/<file>.json
//
// Idempotent — a document whose status is already a valid new-enum value is left
// untouched, so re-running after a partial apply is safe.
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Application from '../models/Application.js';
import { ApplicationStatuses } from '../utils/validators/applicationValidators.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKUP_DIR = path.join(__dirname, 'migration-backups');

const OLD_STATUS_MAP = {
  in_progress: 'draft',
  submitted: 'submitted',
  offer_received: 'offer_unconditional',
  enrolled: 'cas_i20_coe_issued',
  rejected: 'rejected',
};

const applyChanges = process.argv.includes('--apply');
const rollbackIndex = process.argv.indexOf('--rollback');
const rollbackFile = rollbackIndex !== -1 ? process.argv[rollbackIndex + 1] : null;

function displayApplication(a) {
  return `${a._id} | lead ${a.lead} | ${a.status}`;
}

async function runRollback(filePath) {
  const resolved = path.isAbsolute(filePath) ? filePath : path.join(__dirname, filePath);
  const raw = await fs.readFile(resolved, 'utf-8');
  const backup = JSON.parse(raw);

  console.log(`Mode: ${applyChanges ? 'APPLY' : 'DRY RUN'}`);
  console.log(`Rolling back ${backup.entries.length} application(s) from ${resolved} (backup taken ${backup.takenAt})`);

  let reverted = 0;
  let skipped = 0;

  for (const entry of backup.entries) {
    // eslint-disable-next-line no-await-in-loop -- small one-time script, sequential is fine
    const current = await Application.findById(entry._id).select('_id status');
    if (!current || current.status !== entry.toStatus) {
      // Status has moved on since the migration (or the row no longer exists) — do not
      // stomp on whatever happened after; leave it alone and flag for manual review.
      skipped += 1;
      console.log(`  SKIP (status changed since migration): ${entry._id}`);
      continue;
    }

    console.log(`  ${applyChanges ? 'REVERT' : 'WOULD REVERT'}: ${entry._id} | ${entry.toStatus} -> ${entry.fromStatus}`);
    if (!applyChanges) continue;

    // eslint-disable-next-line no-await-in-loop
    await Application.updateOne({ _id: entry._id }, { $set: { status: entry.fromStatus } });
    reverted += 1;
  }

  if (!applyChanges) {
    console.log('\nNo changes written. Review the report, then rerun with --apply added.');
  } else {
    console.log(`\nReverted: ${reverted}. Skipped (changed since migration): ${skipped}.`);
  }
}

try {
  await connectDB();

  if (rollbackFile) {
    await runRollback(rollbackFile);
  } else {
    const applications = await Application.find({}).lean();

    const updates = [];
    const backupEntries = [];
    const unmapped = [];
    let alreadyValid = 0;

    for (const a of applications) {
      if (ApplicationStatuses.includes(a.status)) {
        alreadyValid += 1;
        continue;
      }

      const targetStatus = OLD_STATUS_MAP[a.status];
      if (!targetStatus) {
        unmapped.push(a);
        continue;
      }

      updates.push({ updateOne: { filter: { _id: a._id }, update: { $set: { status: targetStatus } } } });
      backupEntries.push({ _id: a._id, fromStatus: a.status, toStatus: targetStatus });
    }

    console.log(`Mode: ${applyChanges ? 'APPLY' : 'DRY RUN'}`);
    console.log(`Applications scanned: ${applications.length}`);
    console.log(`Already valid (new enum, no change needed): ${alreadyValid}`);
    console.log(`To migrate (old enum -> new enum): ${updates.length}`);
    console.log(`Unmapped status values (needs manual review): ${unmapped.length}`);

    for (const a of unmapped) console.log(`  UNMAPPED: ${displayApplication(a)}`);
    for (const entry of backupEntries) {
      console.log(`  ${applyChanges ? 'MIGRATE' : 'WOULD MIGRATE'}: ${entry._id} | ${entry.fromStatus} -> ${entry.toStatus}`);
    }

    if (!applyChanges) {
      console.log('\nNo changes written. Review the report, then rerun with --apply.');
    } else if (updates.length === 0) {
      console.log('\nNo updates were necessary.');
    } else {
      await fs.mkdir(BACKUP_DIR, { recursive: true });
      const backupPath = path.join(
        BACKUP_DIR,
        `${new Date().toISOString().replace(/[:.]/g, '-')}-application-status-migration.json`
      );
      await fs.writeFile(
        backupPath,
        JSON.stringify({ takenAt: new Date().toISOString(), entries: backupEntries }, null, 2)
      );
      console.log(`\nRollback backup written: ${backupPath}`);

      try {
        const result = await Application.bulkWrite(updates, { ordered: false });
        console.log(`Migrated applications: ${result.modifiedCount}`);
      } catch (bulkError) {
        // ordered:false means non-failing ops still applied — report what succeeded so
        // a rerun (idempotent on already-migrated documents) can safely retry only the rest.
        const modified = bulkError.result?.modifiedCount ?? bulkError.result?.result?.nModified ?? 0;
        console.error(`\nSome updates failed (${modified} succeeded). Rerun after fixing the cause below:`);
        for (const writeError of bulkError.writeErrors || []) {
          console.error(`  index ${writeError.index}: ${writeError.errmsg}`);
        }
      }
    }
  }
} catch (error) {
  console.error('Application status migration failed:', error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
