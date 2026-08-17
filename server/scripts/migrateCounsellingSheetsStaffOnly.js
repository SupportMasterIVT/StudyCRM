// Sets Document.staffOnly = true on every existing Counselling Sheet document, so
// pre-existing internal reference sheets stop being visible to students. New uploads
// under this category are already pre-checked staff-only by the upload form (see
// Documents.jsx) -- this is the one-time catch-up for documents uploaded before that
// existed.
//
// Safe default (no writes):
//   node scripts/migrateCounsellingSheetsStaffOnly.js
//
// Apply reviewed updates (also writes a rollback backup file before touching data):
//   node scripts/migrateCounsellingSheetsStaffOnly.js --apply
//
// Undo a previous --apply run:
//   node scripts/migrateCounsellingSheetsStaffOnly.js --rollback migration-backups/<file>.json
//
// Idempotent -- a document that's already staffOnly: true is left untouched, so
// re-running after a partial apply is safe.
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Document from '../models/Document.js';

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
  console.log(`Rolling back ${backup.entries.length} document(s) from ${resolved} (backup taken ${backup.takenAt})`);

  let reverted = 0;
  let skipped = 0;

  for (const entry of backup.entries) {
    // eslint-disable-next-line no-await-in-loop -- small one-time script, sequential is fine
    const current = await Document.findById(entry._id).select('staffOnly');
    if (!current || current.staffOnly !== true) {
      // Already flipped back (or the document is gone) since the migration ran --
      // don't stomp on whatever's there now.
      skipped += 1;
      console.log(`  SKIP (already changed since migration): ${entry._id}`);
      continue;
    }

    console.log(`  ${applyChanges ? 'REVERT' : 'WOULD REVERT'}: ${entry._id} | staffOnly true -> false`);
    if (!applyChanges) continue;

    // eslint-disable-next-line no-await-in-loop
    await Document.updateOne({ _id: entry._id }, { $set: { staffOnly: false } });
    reverted += 1;
  }

  if (!applyChanges) {
    console.log('\nNo changes written. Review the report, then rerun with --apply added.');
  } else {
    console.log(`\nReverted: ${reverted}. Skipped (already changed since migration): ${skipped}.`);
  }
}

try {
  await connectDB();

  if (rollbackFile) {
    await runRollback(rollbackFile);
  } else {
    const documents = await Document.find({ category: 'counselling_sheet', staffOnly: { $ne: true } }).select(
      '_id title staffOnly'
    );

    console.log(`Mode: ${applyChanges ? 'APPLY' : 'DRY RUN'}`);
    console.log(`Counselling Sheet documents not yet staff-only: ${documents.length}`);

    for (const doc of documents) {
      console.log(`  ${applyChanges ? 'MIGRATE' : 'WOULD MIGRATE'}: ${doc._id} | "${doc.title}" | staffOnly false -> true`);
    }

    if (!applyChanges) {
      console.log('\nNo changes written. Review the report, then rerun with --apply.');
    } else if (documents.length === 0) {
      console.log('\nNo updates were necessary.');
    } else {
      await fs.mkdir(BACKUP_DIR, { recursive: true });
      const backupPath = path.join(
        BACKUP_DIR,
        `${new Date().toISOString().replace(/[:.]/g, '-')}-counselling-sheets-staff-only-migration.json`
      );
      await fs.writeFile(
        backupPath,
        JSON.stringify({ takenAt: new Date().toISOString(), entries: documents.map((d) => ({ _id: d._id })) }, null, 2)
      );
      console.log(`\nRollback backup written: ${backupPath}`);

      const result = await Document.updateMany(
        { _id: { $in: documents.map((d) => d._id) } },
        { $set: { staffOnly: true } }
      );
      console.log(`Migrated documents: ${result.modifiedCount}`);
    }
  }
} catch (error) {
  console.error('Counselling Sheet staff-only migration failed:', error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
