require('dotenv').config();
const { runEvaluationSuite } = require('../src/services/eval/evalHarness');

async function main() {
  const scorecard = await runEvaluationSuite();
  console.log(JSON.stringify(scorecard, null, 2));
  if (!scorecard.overallPassed) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
