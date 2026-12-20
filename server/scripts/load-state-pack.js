require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB } = require('../src/config/db');
const { loadStatePack, runStatePackTests, importStatePackToDb } = require('../src/services/zoning/statePackLoader');

async function run() {
  const slug = process.argv[2];
  const approveVerified = process.argv.includes('--approve');

  if (!slug) {
    console.error('Usage: node scripts/load-state-pack.js <state-slug> [--approve]');
    process.exit(1);
  }

  const pack = loadStatePack(slug);
  const testReport = runStatePackTests(pack);
  console.log(`State Pack "${pack.meta.state}" test pack: ${testReport.passed}/${testReport.total} passed`);
  if (testReport.failed > 0) {
    console.error('Test pack failures:', testReport.results.filter((r) => !r.passed));
    process.exit(1);
  }

  await connectDB();
  const res = await importStatePackToDb(pack, { approveVerified });
  console.log(`Imported "${pack.meta.state}" (${res.status}): ${res.zonesUpserted} zones, ${res.rulesUpserted} rules.`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
