// Assigns human-readable lead codes to existing leads that do not have one.
//
// Safe default (no writes):
//   node scripts/backfillLeadCodes.js
//
// Apply reviewed updates:
//   node scripts/backfillLeadCodes.js --apply
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Lead from '../models/Lead.js';
import {
  ensureLeadCounterAtLeast,
  generateLeadCode,
  getLeadCodeDateKey,
  parseLeadCode,
} from '../utils/leadCode.js';

const applyChanges = process.argv.includes('--apply');

try {
  await connectDB();

  const existingCodedLeads = await Lead.find({ leadCode: { $exists: true, $ne: '' } })
    .select('leadCode')
    .lean();
  const maximums = new Map();

  for (const lead of existingCodedLeads) {
    const parsed = parseLeadCode(lead.leadCode);
    if (!parsed) continue;
    maximums.set(parsed.dateKey, Math.max(maximums.get(parsed.dateKey) || 0, parsed.sequence));
  }

  const missingLeads = await Lead.find({
    $or: [{ leadCode: { $exists: false } }, { leadCode: null }, { leadCode: '' }],
  })
    .select('_id name createdAt')
    .sort({ createdAt: 1, _id: 1 })
    .lean();

  console.log(`Mode: ${applyChanges ? 'APPLY' : 'DRY RUN'}`);
  console.log(`Existing coded leads: ${existingCodedLeads.length}`);
  console.log(`Leads requiring a code: ${missingLeads.length}`);

  const previewCounters = new Map(maximums);
  for (const lead of missingLeads) {
    const dateKey = getLeadCodeDateKey(lead.createdAt || new Date());
    const next = (previewCounters.get(dateKey) || 0) + 1;
    previewCounters.set(dateKey, next);
    console.log(`  ${lead._id} | ${lead.name} | SATW-${dateKey}-${String(next).padStart(4, '0')}`);
  }

  if (!applyChanges) {
    console.log('\nNo changes written. Review the preview, then rerun with --apply.');
  } else {
    // All leads reaching this backfill predate the Agent/Partner addendum
    // (2026-07-30) — every code assigned here is SATW-prefixed.
    for (const [dateKey, sequence] of maximums) {
      await ensureLeadCounterAtLeast('SATW', dateKey, sequence);
    }

    let updated = 0;
    for (const lead of missingLeads) {
      const leadCode = await generateLeadCode('SATW', lead.createdAt || new Date());
      const result = await Lead.updateOne(
        {
          _id: lead._id,
          $or: [{ leadCode: { $exists: false } }, { leadCode: null }, { leadCode: '' }],
        },
        { $set: { leadCode } }
      );
      updated += result.modifiedCount;
    }

    console.log(`\nLead codes assigned: ${updated}`);
    console.log('No leads were deleted or otherwise migrated.');
  }
} catch (error) {
  console.error('Lead-code backfill failed:', error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
