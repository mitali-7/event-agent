// Dev only: creates demo users. Safe to re-run (upserts by email).
import '../src/config/env.js';
import mongoose from 'mongoose';
import { connectDb } from '../src/config/db.js';
import User from '../src/models/User.js';

const PASSWORD = 'password123';

const users = [
  { name: 'Chitra Menon', email: 'cmo@demo.com', role: 'cmo', phone: '+910000000001' },
  { name: 'Rohan Kapoor', email: 'ceo@demo.com', role: 'ceo', phone: '+910000000002' },
  { name: 'Aarav Shah', email: 'aarav@demo.com', role: 'employee', phone: '+910000000003' },
  { name: 'Diya Nair', email: 'diya@demo.com', role: 'employee', phone: '+910000000004' },
  { name: 'Kabir Rao', email: 'kabir@demo.com', role: 'employee', phone: '+910000000005' },
];

await connectDb();
const passwordHash = await User.hash(PASSWORD);

for (const u of users) {
  await User.findOneAndUpdate({ email: u.email }, { ...u, passwordHash }, { upsert: true, new: true });
}

console.log(`Seeded ${users.length} users. Password for all: ${PASSWORD}`);
await mongoose.disconnect();
