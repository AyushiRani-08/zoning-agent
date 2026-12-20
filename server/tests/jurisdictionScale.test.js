const test = require('node:test');
const assert = require('node:assert');
const { resolveJurisdiction, JURISDICTION_PRECEDENCE } = require('../src/services/zoning/jurisdictionResolver');
const { loadStatePack, listStatePacks, runStatePackTests } = require('../src/services/zoning/statePackLoader');
const { getCoverageRegistry } = require('../src/services/zoning/coverageRegistry');
const { runStudy, rectPlot } = require('../src/services/feasibility/calculator');
const app = require('../src/app');

test('jurisdictionResolver follows special_area > zone > authority > state precedence', () => {
  assert.ok(JURISDICTION_PRECEDENCE.special_area > JURISDICTION_PRECEDENCE.zone);
  assert.ok(JURISDICTION_PRECEDENCE.zone > JURISDICTION_PRECEDENCE.authority);
  assert.ok(JURISDICTION_PRECEDENCE.authority > JURISDICTION_PRECEDENCE.state);

  const candidates = [
    { code: 'TN-STATE', region: 'Tamil Nadu', jurisdictionLevel: 'state', authority: 'GoTN' },
    { code: 'CMDA-IND', region: 'Tamil Nadu', jurisdictionLevel: 'authority', authority: 'CMDA' },
    { code: 'SIPCOT-1', region: 'Tamil Nadu', jurisdictionLevel: 'special_area', authority: 'SIPCOT' },
  ];
  const res = resolveJurisdiction(candidates);
  assert.strictEqual(res.ambiguous, false);
  assert.strictEqual(res.zone.code, 'SIPCOT-1');
  assert.strictEqual(res.hierarchyChain.length, 3);
});

test('jurisdictionResolver flags ambiguity when two zones tie at the highest level', () => {
  const candidates = [
    { code: 'IND-1', region: 'Tamil Nadu', jurisdictionLevel: 'zone' },
    { code: 'COM-1', region: 'Tamil Nadu', jurisdictionLevel: 'zone' },
  ];
  const res = resolveJurisdiction(candidates);
  assert.strictEqual(res.ambiguous, true);
  assert.strictEqual(res.zone, null);
});

test('State packs load, validate, and pass their embedded test packs without code changes', () => {
  const packs = listStatePacks();
  assert.ok(packs.length >= 2);

  for (const slug of ['tamil-nadu', 'maharashtra']) {
    const pack = loadStatePack(slug);
    const report = runStatePackTests(pack);
    assert.ok(report.total > 0);
    assert.strictEqual(report.failed, 0, `State pack ${slug} failed test cases`);
  }
});

test('Conditional rule matches roadWidthM, plotAreaSqM, and intendedUses together', () => {
  const rule = {
    zoneCode: 'TEST-1',
    permittedUses: ['warehouse', 'light_industry'],
    conditionalUses: ['cold_storage'],
    far: 1.0,
    minRoadWidthM: 7,
    maxHeightM: 18,
    setbacks: { front: 6, side: 3, rear: 2 },
    source: 'Test Gazette',
    conditions: [
      {
        label: 'Warehouse >= 2000m2 on 15m road',
        intendedUses: ['warehouse'],
        minRoadWidthM: 15,
        minPlotAreaSqM: 2000,
        far: 1.8,
        setbacks: { front: 7.5, side: 4, rear: 3 },
      },
    ],
  };

  const largePlot = rectPlot(76.96, 11.0, 50, 50); // ~2500 m2
  const warehouseStudy = runStudy(largePlot, 'warehouse', rule, { roadWidthM: 15 });
  assert.strictEqual(warehouseStudy.appliedFar, 1.8);

  // Different intendedUse does NOT trigger the warehouse-only condition
  const lightIndStudy = runStudy(largePlot, 'light_industry', rule, { roadWidthM: 15 });
  assert.strictEqual(lightIndStudy.appliedFar, 1.0);
});

test('Coverage registry returns verified, draft, and unavailable states via GET /api/coverage', async () => {
  const list = await getCoverageRegistry();
  assert.ok(list.some((s) => s.state === 'Tamil Nadu' && s.status === 'verified'));
  assert.ok(list.some((s) => s.state === 'Maharashtra' && s.status === 'draft'));
  assert.ok(list.some((s) => s.state === 'Karnataka' && s.status === 'unavailable'));

  let server;
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  const base = `http://localhost:${server.address().port}`;
  try {
    const res = await fetch(`${base}/api/coverage`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body.coverage));
  } finally {
    server.close();
  }
});
