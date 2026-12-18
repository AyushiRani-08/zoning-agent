require('dotenv').config();
const mongoose = require('mongoose');
const Rule = require('../src/models/Rule');
const ruleData = require('../data/rules/tn-green-agricultural-warehouse-2026.json');

async function seed() {
  const uri = process.env.MONGODB_URI;
  if (!uri || uri.includes('<')) {
    console.error('Error: MONGODB_URI is missing or still contains a placeholder.');
    process.exit(1);
  }

  console.log('Connecting to MongoDB...');
  await mongoose.connect(uri);
  console.log('Connected.');

  await Rule.syncIndexes();
  const seedRule = {
    ...ruleData,
    status: process.env.NODE_ENV === 'test' ? 'active' : ruleData.status,
  };
  const rule = await Rule.findOneAndUpdate(
    { ruleVersion: seedRule.ruleVersion },
    seedRule,
    { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true }
  );
  console.log(`Seeded MongoDB rule ${rule.ruleVersion} (${rule.status}).`);
  console.log('No zoning polygons are seeded; only sourced active zone geometry may be used for automatic lookup.');

  await mongoose.disconnect();
  console.log('Database disconnected.');
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});

