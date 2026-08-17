// One-time cleanup: removes test/dev-session records from the "test" database this
// server's local MONGO_URI resolves to (see config/db.js -- no db name in the
// connection string means the driver defaults to "test"). Confirmed with the user,
// collection by collection, before writing this:
//   - Keep: the Admin counselor account (admin@studyatw.com), the 75 documents with
//     deletedAt: null, and every configuration collection (pipeline stages, alert
//     rules, document requirements, scoring factors, country processes, comm
//     templates, commission rates, escalation rules) -- these aren't test data, they're
//     the app's own working configuration.
//   - Delete: all leads, the one non-admin ("Test") counselor, followups,
//     duplicate-match logs, applications, lead-documents, the 16 already
//     soft-deleted documents (deletedAt set), lead counters, and the MxChat cursor.
// The tracker's own data (Programme/Scholarship/etc.) lives in a separate Postgres
// database entirely -- not reachable from here, untouched by this script.
//
// Safe default (no writes):
//   node scripts/cleanupTestData.js
//
// Apply (writes a full JSON backup of every affected collection before deleting):
//   node scripts/cleanupTestData.js --apply
//
// Undo a previous --apply run (re-inserts every backed-up document):
//   node scripts/cleanupTestData.js --rollback migration-backups/<file>.json
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKUP_DIR = path.join(__dirname, 'migration-backups');
const ADMIN_EMAIL = 'admin@studyatw.com';

const applyChanges = process.argv.includes('--apply');
const rollbackIndex = process.argv.indexOf('--rollback');
const rollbackFile = rollbackIndex !== -1 ? process.argv[rollbackIndex + 1] : null;

// { collection name -> delete filter }. Every one of these also gets its full
// pre-delete contents written to the backup file below before anything is removed.
const TARGETS = {
  leads: {},
  followups: {},
  duplicatematchlogs: {},
  applications: {},
  leaddocuments: {},
  leadcounters: {},
  mxchatcursors: {},
  counselors: { email: { $ne: ADMIN_EMAIL } },
  documents: { deletedAt: { $ne: null } },
};

async function runRollback(filePath) {
  const resolved = path.isAbsolute(filePath) ? filePath : path.join(__dirname, filePath);
  const raw = await fs.readFile(resolved, 'utf-8');
  const backup = JSON.parse(raw);
  const db = mongoose.connection.db;

  console.log(`Mode: ${applyChanges ? 'APPLY' : 'DRY RUN'}`);
  console.log(`Restoring from ${resolved} (backup taken ${backup.takenAt})`);

  for (const [name, docs] of Object.entries(backup.collections)) {
    console.log(`  ${applyChanges ? 'RESTORE' : 'WOULD RESTORE'}: ${name} (${docs.length} document(s))`);
    if (!applyChanges || docs.length === 0) continue;
    // eslint-disable-next-line no-await-in-loop -- one-time script, sequential is fine
    await db.collection(name).insertMany(docs, { ordered: false }).catch((err) => {
      console.error(`    Some inserts into ${name} failed (likely already restored):`, err.message);
    });
  }

  if (!applyChanges) {
    console.log('\nNo changes written. Review the report, then rerun with --apply added.');
  } else {
    console.log('\nRestore complete.');
  }
}

try {
  await connectDB();
  const db = mongoose.connection.db;

  if (rollbackFile) {
    await runRollback(rollbackFile);
  } else {
    console.log(`Mode: ${applyChanges ? 'APPLY' : 'DRY RUN'}`);
    console.log(`Database: ${db.databaseName}\n`);

    const counts = {};
    const backupCollections = {};

    for (const [name, filter] of Object.entries(TARGETS)) {
      const docs = await db.collection(name).find(filter).toArray();
      counts[name] = docs.length;
      backupCollections[name] = docs;
      console.log(`${applyChanges ? 'WILL DELETE' : 'WOULD DELETE'}: ${name} -- ${docs.length} document(s)`);
    }

    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    console.log(`\nTotal documents to delete: ${total}`);
    console.log('Kept untouched: Admin counselor account, 75 live documents (deletedAt: null),');
    console.log('all configuration collections (pipeline stages, alert rules, document');
    console.log('requirements, scoring factors, country processes, comm templates, commission');
    console.log('rates, escalation rules). Tracker (Postgres) data is a separate database, not');
    console.log('touched by this script at all.');

    if (!applyChanges) {
      console.log('\nNo changes written. Review the report, then rerun with --apply.');
    } else if (total === 0) {
      console.log('\nNothing to delete.');
    } else {
      await fs.mkdir(BACKUP_DIR, { recursive: true });
      const backupPath = path.join(
        BACKUP_DIR,
        `${new Date().toISOString().replace(/[:.]/g, '-')}-test-data-cleanup.json`
      );
      await fs.writeFile(
        backupPath,
        JSON.stringify({ takenAt: new Date().toISOString(), collections: backupCollections }, null, 2)
      );
      console.log(`\nBackup written: ${backupPath}`);

      for (const [name, filter] of Object.entries(TARGETS)) {
        // eslint-disable-next-line no-await-in-loop
        const result = await db.collection(name).deleteMany(filter);
        console.log(`  Deleted from ${name}: ${result.deletedCount}`);
      }
      console.log('\nCleanup complete.');
    }
  }
} catch (error) {
  console.error('Cleanup failed:', error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
