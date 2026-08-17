// Recomputes Lead.normalizedPhone using the shared Indian phone normalizer.
//
// Safe default (no writes):
//   node scripts/renormalizePhones.js
//
// Apply reviewed updates:
//   node scripts/renormalizePhones.js --apply
//
// This script reports collisions but never merges or deletes leads.
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Lead from '../models/Lead.js';
import { normalizePhone } from '../utils/normalizePhone.js';

const applyChanges = process.argv.includes('--apply');

function displayLead(lead) {
  return `${lead._id} | ${lead.name} | ${lead.phone || '(no phone)'}`;
}

try {
  await connectDB();

  const leads = await Lead.find({})
    .select('_id name phone normalizedPhone')
    .sort({ createdAt: 1 })
    .lean();

  const updates = [];
  const byNormalizedPhone = new Map();

  for (const lead of leads) {
    const normalizedPhone = normalizePhone(lead.phone);

    if (normalizedPhone !== (lead.normalizedPhone || '')) {
      updates.push({
        updateOne: {
          filter: { _id: lead._id },
          update: { $set: { normalizedPhone } },
        },
      });
    }

    if (normalizedPhone) {
      const matches = byNormalizedPhone.get(normalizedPhone) || [];
      matches.push(lead);
      byNormalizedPhone.set(normalizedPhone, matches);
    }
  }

  const collisions = [...byNormalizedPhone.entries()].filter(([, matches]) => matches.length > 1);

  console.log(`Mode: ${applyChanges ? 'APPLY' : 'DRY RUN'}`);
  console.log(`Leads scanned: ${leads.length}`);
  console.log(`Phone values requiring update: ${updates.length}`);
  console.log(`Normalized-phone collision groups: ${collisions.length}`);

  for (const [normalizedPhone, matches] of collisions) {
    console.log(`\nCollision: ${normalizedPhone}`);
    for (const lead of matches) console.log(`  ${displayLead(lead)}`);
  }

  if (!applyChanges) {
    console.log('\nNo changes written. Review the report, then rerun with --apply.');
  } else if (updates.length === 0) {
    console.log('\nNo updates were necessary.');
  } else {
    const result = await Lead.bulkWrite(updates, { ordered: false });
    console.log(`\nUpdated leads: ${result.modifiedCount}`);
    console.log('No leads were merged or deleted.');
  }
} catch (error) {
  console.error('Phone re-normalization failed:', error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
