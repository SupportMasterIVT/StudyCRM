// Migrates Counselor.role from the old flat 4-value enum ('counselor' / 'admin' /
// 'agent' / 'partner') to the blueprint's 7-role permission-flag model (Chunk 13,
// 11_BLUEPRINT_DATA_MODEL.md, 15_BLUEPRINT_ALERTS_ROLES.md), and backfills the 6
// permission-flag fields on every Counselor document from its role preset
// (rolePermissions.js). User-confirmed mapping (2026-07-31):
//   - 'counselor' -> 'counsellor' (old-spelling rename only, same permission shape)
//   - 'admin'     -> 'owner_board'
//   - 'agent'/'partner' unchanged (already valid role names)
// Every document also gets its permission flags backfilled from the resolved role's
// preset, including ones whose role string doesn't change (e.g. 'agent') but which
// predate Chunk 13 and so never had flags written.
//
// Safe default (no writes):
//   node scripts/migrateEmployeeRoles.js
//
// Apply reviewed updates (also writes a rollback backup file before touching data):
//   node scripts/migrateEmployeeRoles.js --apply
//
// Undo a previous --apply run:
//   node scripts/migrateEmployeeRoles.js --rollback migration-backups/<file>.json
//
// Idempotent — a document whose role and flags already match its target preset is
// left untouched, so re-running after a partial apply is safe.
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Counselor from '../models/Counselor.js';
import { EMPLOYEE_ROLES, PERMISSION_FLAGS, permissionsForRole } from '../utils/rolePermissions.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKUP_DIR = path.join(__dirname, 'migration-backups');

const OLD_ROLE_MAP = {
  counselor: 'counsellor',
  admin: 'owner_board',
};

const applyChanges = process.argv.includes('--apply');
const rollbackIndex = process.argv.indexOf('--rollback');
const rollbackFile = rollbackIndex !== -1 ? process.argv[rollbackIndex + 1] : null;

function displayCounselor(c) {
  return `${c._id} | ${c.name} | ${c.email} | ${c.role}`;
}

function flagsDiffer(current, target) {
  return PERMISSION_FLAGS.some((flag) => !!current[flag] !== !!target[flag]);
}

async function runRollback(filePath) {
  const resolved = path.isAbsolute(filePath) ? filePath : path.join(__dirname, filePath);
  const raw = await fs.readFile(resolved, 'utf-8');
  const backup = JSON.parse(raw);

  console.log(`Mode: ${applyChanges ? 'APPLY' : 'DRY RUN'}`);
  console.log(`Rolling back ${backup.entries.length} counselor(s) from ${resolved} (backup taken ${backup.takenAt})`);

  let reverted = 0;
  let skipped = 0;

  for (const entry of backup.entries) {
    // eslint-disable-next-line no-await-in-loop -- small one-time script, sequential is fine
    const current = await Counselor.findById(entry._id).select('_id role');
    if (!current || current.role !== entry.toRole) {
      // Role has moved on since the migration (or the account no longer exists) — do
      // not stomp on whatever happened after; leave it alone and flag for manual review.
      skipped += 1;
      console.log(`  SKIP (role changed since migration): ${entry.email}`);
      continue;
    }

    console.log(`  ${applyChanges ? 'REVERT' : 'WOULD REVERT'}: ${entry.email} | ${entry.toRole} -> ${entry.fromRole}`);
    if (!applyChanges) continue;

    const set = { role: entry.fromRole };
    for (const flag of PERMISSION_FLAGS) set[flag] = entry.fromFlags[flag];
    // eslint-disable-next-line no-await-in-loop
    await Counselor.updateOne({ _id: entry._id }, { $set: set });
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
    const counselors = await Counselor.find({}).lean();

    const updates = [];
    const backupEntries = [];
    const unmapped = [];
    let roleRenames = 0;
    let flagsOnlyBackfills = 0;

    for (const c of counselors) {
      const targetRole = OLD_ROLE_MAP[c.role] || c.role;
      if (!EMPLOYEE_ROLES.includes(targetRole)) {
        unmapped.push(c);
        continue;
      }

      const targetFlags = permissionsForRole(targetRole);
      const currentFlags = Object.fromEntries(PERMISSION_FLAGS.map((flag) => [flag, c[flag]]));
      const roleChanged = targetRole !== c.role;
      if (!roleChanged && !flagsDiffer(currentFlags, targetFlags)) continue; // already migrated

      if (roleChanged) roleRenames += 1;
      else flagsOnlyBackfills += 1;

      const set = { role: targetRole, ...targetFlags };
      updates.push({ updateOne: { filter: { _id: c._id }, update: { $set: set } } });
      backupEntries.push({
        _id: c._id,
        email: c.email,
        fromRole: c.role,
        toRole: targetRole,
        fromFlags: currentFlags,
      });
    }

    console.log(`Mode: ${applyChanges ? 'APPLY' : 'DRY RUN'}`);
    console.log(`Counselors scanned: ${counselors.length}`);
    console.log(`Role renames (old enum -> blueprint role): ${roleRenames}`);
    console.log(`Flags-only backfills (role already valid, flags missing/stale): ${flagsOnlyBackfills}`);
    console.log(`Already fully migrated: ${counselors.length - updates.length - unmapped.length}`);
    console.log(`Unmapped role values (needs manual review): ${unmapped.length}`);

    for (const c of unmapped) console.log(`  UNMAPPED: ${displayCounselor(c)}`);

    if (!applyChanges) {
      console.log('\nNo changes written. Review the report, then rerun with --apply.');
    } else if (updates.length === 0) {
      console.log('\nNo updates were necessary.');
    } else {
      await fs.mkdir(BACKUP_DIR, { recursive: true });
      const backupPath = path.join(
        BACKUP_DIR,
        `${new Date().toISOString().replace(/[:.]/g, '-')}-employee-role-migration.json`
      );
      await fs.writeFile(
        backupPath,
        JSON.stringify({ takenAt: new Date().toISOString(), entries: backupEntries }, null, 2)
      );
      console.log(`\nRollback backup written: ${backupPath}`);

      try {
        const result = await Counselor.bulkWrite(updates, { ordered: false });
        console.log(`Migrated counselors: ${result.modifiedCount}`);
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
  console.error('Employee role migration failed:', error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
