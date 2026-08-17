// Migrates Lead.targetCountry2 (a single string field, removed 2026-08-07) into the
// new Lead.additionalTargetCountries array field, so a student's secondary country
// preference isn't lost, and the new field can hold more than one going forward.
// targetCountry1 is untouched — it stays the one "primary" field that drives HRDA/
// Apostille/document-checklist/CONTACTED-gate logic, exactly as before.
//
// Safe default (no writes):
//   node scripts/migrateTargetCountries.js
//
// Apply reviewed updates (also writes a rollback backup file before touching data):
//   node scripts/migrateTargetCountries.js --apply
//
// Undo a previous --apply run:
//   node scripts/migrateTargetCountries.js --rollback migration-backups/<file>.json
//
// Idempotent — a document with no targetCountry2 value left (already migrated, or
// never had one) is left untouched, so re-running after a partial apply is safe.
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Lead from '../models/Lead.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKUP_DIR = path.join(__dirname, 'migration-backups');

const applyChanges = process.argv.includes('--apply');
const rollbackIndex = process.argv.indexOf('--rollback');
const rollbackFile = rollbackIndex !== -1 ? process.argv[rollbackIndex + 1] : null;

async function runRollback(filePath) {
  const resolved = path.isAbsolute(filePath) ? filePath : path.join(__dirname, filePath);
  const raw = await fs.readFile(resolved, 'utf-8');
  const backup = JSON.parse(raw);

  console.log(`Mode: ${applyChanges ? 'APPLY' : 'DRY RUN'}`);
  console.log(`Rolling back ${backup.entries.length} lead(s) from ${resolved} (backup taken ${backup.takenAt})`);

  let reverted = 0;
  let skipped = 0;

  for (const entry of backup.entries) {
    // Raw collection driver, not the Mongoose model — Model methods silently strip
    // `targetCountry2` before it reaches the DB by default (Mongoose's strict mode
    // drops any field not declared in the current schema, and it was removed from
    // Lead.js's schema as part of this same migration).
    // eslint-disable-next-line no-await-in-loop -- small one-time script, sequential is fine
    const current = await mongoose.connection.collection('leads')
      .findOne({ _id: entry._id }, { projection: { additionalTargetCountries: 1 } });
    const currentValue = current?.additionalTargetCountries || [];
    const stillMatchesMigration = currentValue.length === 1 && currentValue[0] === entry.migratedValue;
    if (!current || !stillMatchesMigration) {
      // additionalTargetCountries has moved on since the migration (someone added more
      // countries, or the row no longer exists) — do not stomp on real work done since;
      // leave it alone and flag for manual review.
      skipped += 1;
      console.log(`  SKIP (value changed since migration): ${entry._id}`);
      continue;
    }

    console.log(`  ${applyChanges ? 'REVERT' : 'WOULD REVERT'}: ${entry._id} | additionalTargetCountries [${entry.migratedValue}] -> targetCountry2 "${entry.migratedValue}"`);
    if (!applyChanges) continue;

    // eslint-disable-next-line no-await-in-loop
    await mongoose.connection.collection('leads').updateOne(
      { _id: entry._id },
      { $set: { targetCountry2: entry.migratedValue }, $unset: { additionalTargetCountries: '' } }
    );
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
    // Read the raw (pre-schema-removal-would-strip-it) targetCountry2 value straight
    // from the collection — Mongoose's own model no longer declares this field, so a
    // normal Lead.find() wouldn't surface it even though it may still be sitting in
    // existing documents.
    const leads = await mongoose.connection.collection('leads')
      .find({ targetCountry2: { $exists: true, $ne: '' } })
      .project({ _id: 1, targetCountry2: 1, additionalTargetCountries: 1 })
      .toArray();

    const updates = [];
    const backupEntries = [];
    let alreadyMigrated = 0;

    for (const lead of leads) {
      if (lead.additionalTargetCountries?.includes(lead.targetCountry2)) {
        alreadyMigrated += 1;
        continue;
      }
      const newValue = [...(lead.additionalTargetCountries || []), lead.targetCountry2];
      updates.push({
        updateOne: {
          filter: { _id: lead._id },
          update: { $set: { additionalTargetCountries: newValue }, $unset: { targetCountry2: '' } },
        },
      });
      backupEntries.push({ _id: lead._id, migratedValue: lead.targetCountry2 });
    }

    console.log(`Mode: ${applyChanges ? 'APPLY' : 'DRY RUN'}`);
    console.log(`Leads with a non-empty targetCountry2: ${leads.length}`);
    console.log(`Already migrated (idempotent no-op): ${alreadyMigrated}`);
    console.log(`To migrate: ${updates.length}`);

    for (const entry of backupEntries) {
      console.log(`  ${applyChanges ? 'MIGRATE' : 'WOULD MIGRATE'}: ${entry._id} | targetCountry2 "${entry.migratedValue}" -> additionalTargetCountries`);
    }

    if (!applyChanges) {
      console.log('\nNo changes written. Review the report, then rerun with --apply.');
    } else if (updates.length === 0) {
      console.log('\nNo updates were necessary.');
    } else {
      await fs.mkdir(BACKUP_DIR, { recursive: true });
      const backupPath = path.join(
        BACKUP_DIR,
        `${new Date().toISOString().replace(/[:.]/g, '-')}-target-countries-migration.json`
      );
      await fs.writeFile(
        backupPath,
        JSON.stringify({ takenAt: new Date().toISOString(), entries: backupEntries }, null, 2)
      );
      console.log(`\nRollback backup written: ${backupPath}`);

      try {
        const result = await Lead.collection.bulkWrite(updates.map((u) => u), { ordered: false });
        console.log(`Migrated leads: ${result.modifiedCount}`);
      } catch (bulkError) {
        const modified = bulkError.result?.modifiedCount ?? bulkError.result?.result?.nModified ?? 0;
        console.error(`\nSome updates failed (${modified} succeeded). Rerun after fixing the cause below:`);
        for (const writeError of bulkError.writeErrors || []) {
          console.error(`  index ${writeError.index}: ${writeError.errmsg}`);
        }
      }
    }
  }
} catch (error) {
  console.error('Target country migration failed:', error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
