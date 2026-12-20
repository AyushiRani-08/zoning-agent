const test = require('node:test');
const assert = require('node:assert');
const { runStudy, rectPlot } = require('../src/services/feasibility/calculator');
const { answerBylawQuestion } = require('../src/services/agent/bylawQa');
const { checkRegulatorySources } = require('../src/services/zoning/regulatoryMonitor');
const { runEvaluationSuite } = require('../src/services/eval/evalHarness');
const app = require('../src/app');

test('Warehouse module evaluates truck access, clear height, and loading bays', () => {
  const rule = {
    zoneCode: 'IND-1',
    permittedUses: ['warehouse'],
    conditionalUses: ['cold_storage'],
    far: 1.5,
    minRoadWidthM: 7.0,
    maxHeightM: 18.3,
    setbacks: { front: 6, side: 3, rear: 2 },
    source: 'TNCDBR 2019 Rule 36',
  };
  const plot = rectPlot(76.96, 11.0, 40, 50);

  const okStudy = runStudy(plot, 'warehouse', rule, { roadWidthM: 12, clearHeightM: 12 });
  assert.strictEqual(okStudy.verdict, 'feasible');
  assert.strictEqual(okStudy.warehouseAssessment.truckAccess.class, 'articulated_40ft');
  assert.strictEqual(okStudy.warehouseAssessment.clearHeightCompliant, true);
  assert.ok(okStudy.warehouseAssessment.requiredLorryBays >= 1);

  const tooTallStudy = runStudy(plot, 'warehouse', rule, { roadWidthM: 10, clearHeightM: 20 });
  assert.strictEqual(tooTallStudy.verdict, 'conditionally_feasible');
  assert.strictEqual(tooTallStudy.warehouseAssessment.truckAccess.class, 'rigid_truck');
  assert.strictEqual(tooTallStudy.warehouseAssessment.clearHeightCompliant, false);
});

test('Cited bylaw Q&A returns grounded answer with clause citations via POST /api/feasibility/qa', async () => {
  const direct = await answerBylawQuestion({
    question: 'What is the FSI and front setback for warehouse in Tamil Nadu?',
    region: 'Tamil Nadu',
  });
  assert.ok(direct.answer.length > 10);
  assert.strictEqual(direct.grounded, true);
  assert.ok(Array.isArray(direct.citations) && direct.citations.length > 0);
  assert.ok(direct.citations[0].clauseRef.includes('TNCDBR'));

  let server;
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  const base = `http://localhost:${server.address().port}`;
  try {
    const res = await fetch(`${base}/api/feasibility/qa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'How many lorry bays for warehouse?', region: 'Tamil Nadu' }),
    });
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.ok(body.citations.length > 0);
  } finally {
    server.close();
  }
});

test('Regulatory change monitor detects content changes and handles unreachable portals', async () => {
  const mockFetch = async (url) => {
    if (url.includes('tn.gov.in')) {
      return {
        ok: true,
        text: async () => 'Amended TNCDBR 2019 Gazette v2',
        headers: new Map([['etag', '"v2"']]),
      };
    }
    throw new Error('Portal offline');
  };

  const summary = await checkRegulatorySources({
    fetchImpl: mockFetch,
    previousHashes: {
      'https://www.tn.gov.in/tncdbr-2019': 'old-hash-value',
    },
  });

  assert.ok(summary.totalSources >= 2);
  assert.strictEqual(summary.changesDetected, 1);
  assert.ok(summary.results.some((r) => r.status === 'checked' && r.changeDetected === true));
  assert.ok(summary.results.some((r) => r.status === 'unreachable'));
});

test('Evaluation harness achieves passing plot, extraction, and explanation scores', async () => {
  const scorecard = await runEvaluationSuite();
  assert.strictEqual(scorecard.plotAccuracyPct, 100);
  assert.ok(scorecard.extractionAccuracyPct >= 80);
  assert.strictEqual(scorecard.explanationQualityPct, 100);
  assert.strictEqual(scorecard.overallPassed, true);
});
