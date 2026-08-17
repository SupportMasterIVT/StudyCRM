// One-off bootstrap: creates the first admin Counselor account so someone can log in
// and start using the employee-account-management screens (built in a later phase).
// Usage: node scripts/seedAdmin.js "Name" admin@studyatw.com somePassword123
import bcrypt from 'bcryptjs';
import { connectDB } from '../config/db.js';
import Counselor from '../models/Counselor.js';
import mongoose from 'mongoose';

const [name, email, password] = process.argv.slice(2);

if (!name || !email || !password) {
  console.error('Usage: node scripts/seedAdmin.js "Name" email password');
  process.exit(1);
}

await connectDB();

const existing = await Counselor.findOne({ email });
if (existing) {
  console.error(`A counselor with email ${email} already exists.`);
  process.exit(1);
}

const passwordHash = await bcrypt.hash(password, 10);
await Counselor.create({ name, email, passwordHash, role: 'owner_board', isActive: true });

console.log(`Admin account created for ${email}`);
await mongoose.disconnect();
