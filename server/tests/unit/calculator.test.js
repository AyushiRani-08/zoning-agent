// Hand-calculated examples use the gazette-backed MongoDB seed data.
const test = require('node:test');
const assert = require('node:assert');
const { runStudy: run, rectPlot, validatePlot } = require('../../src/services/feasibility/calculator');
const rules = require('../../data/rules/tn-green-agricultural-warehouse-2026.json');
const runStudy = (plot, use, options) => run(plot, use, rules, options);

const near = (actual, expected, pct = 1) =>
  assert.ok(
    Math.abs(actual - expected) <= (expected * pct) / 100,
    `expected about ${expected}, got ${actual}`
  );

const ORIGIN = [76.96, 11.0];
const WAREHOUSE_USE = 'agricultural_warehouse_non_refrigerated';

test('40 x 50 plot: uniform largest setback, road width 7m', () => {
  // Plot: 2,000m². 2m on all sides: (40 - 4) x (50 - 4) = 1,656m².
  const result = runStudy(rectPlot(...ORIGIN, 40, 50), WAREHOUSE_USE, { roadWidthM: 7 });
  near(result.plotAreaSqM, 2000);
  near(result.buildableFootprintSqM, 1656);
  near(result.maxFootprintSqM, 1656);
  near(result.maxFloorAreaSqM, 4000);
  assert.strictEqual(result.appliedFar, 2);
  assert.strictEqual(result.maxHeightM, 19.5);
  assert.strictEqual(result.verdict, 'feasible');
});

test('40 x 50 plot: green-category front setback at 7m road width', () => {
  // Front 1.5m, rear 2m, sides 2m: (40 - 4) x (50 - 3.5) = 1,674m².
  const result = runStudy(rectPlot(...ORIGIN, 40, 50), WAREHOUSE_USE, {
    frontEdgeIndex: 0,
    roadWidthM: 7,
  });
  near(result.buildableFootprintSqM, 1674);
  near(result.maxFootprintSqM, 1674);
  near(result.maxFloorAreaSqM, 4000);
  assert.strictEqual(result.edgeBreakdown[0].setbackM, 1.5);
  assert.strictEqual(result.edgeBreakdown[2].setbackM, 2);
  assert.strictEqual(result.edgeBreakdown[1].setbackM, 2);
});

test('front setback changes with abutting road width', () => {
  const result = runStudy(rectPlot(...ORIGIN, 40, 50), WAREHOUSE_USE, {
    frontEdgeIndex: 0,
    roadWidthM: 12,
  });
  assert.strictEqual(result.edgeBreakdown[0].setbackM, 3);
  assert.ok(result.appliedCondition.includes('9 m to 18 m'));
});

test('road-width band boundaries choose the more conservative applicable setback', () => {
  const expected = [[9, 3], [18, 4.5], [30.5, 6]];
  for (const [roadWidthM, setbackM] of expected) {
    const result = runStudy(rectPlot(...ORIGIN, 40, 50), WAREHOUSE_USE, {
      frontEdgeIndex: 0,
      roadWidthM,
    });
    assert.strictEqual(result.edgeBreakdown[0].setbackM, setbackM);
  }
});

test('missing road width uses a conservative setback and does not claim feasibility', () => {
  const result = runStudy(rectPlot(...ORIGIN, 40, 50), WAREHOUSE_USE, {
    frontEdgeIndex: 0,
  });
  assert.strictEqual(result.conditionMissing, true);
  assert.strictEqual(result.edgeBreakdown[0].setbackM, 6);
  assert.strictEqual(result.verdict, 'conditionally_feasible');
  assert.ok(result.reasons.some((reason) => reason.includes('cannot be verified')));
});

test('Rule 36 does not impose a plot coverage cap in the current sourced rule', () => {
  const result = runStudy(rectPlot(...ORIGIN, 100, 100), WAREHOUSE_USE, { roadWidthM: 7 });
  near(result.buildableFootprintSqM, 9216);
  near(result.maxFootprintSqM, 9216);
  near(result.maxFloorAreaSqM, 20000);
  assert.strictEqual(rules.groundCoveragePct, null);
});

test('derived metrics include formula and field-level source references', () => {
  const result = runStudy(rectPlot(...ORIGIN, 40, 50), WAREHOUSE_USE, { roadWidthM: 7 });
  const floorAreaTrace = result.derivation.find((entry) => entry.output === 'maxFloorAreaSqM');
  assert.strictEqual(floorAreaTrace.formula, 'plot area × normally permissible FSI');
  assert.ok(floorAreaTrace.source.url.includes('stationeryprinting.tn.gov.in'));
  assert.ok(floorAreaTrace.source.reference.includes('Tables C and D'));
  assert.ok(result.rulesSourceUrl);
});

test('short plot is not feasible after sourced setbacks', () => {
  const result = runStudy(rectPlot(...ORIGIN, 10, 20), WAREHOUSE_USE, {
    frontEdgeIndex: 0,
    roadWidthM: 7,
  });
  near(result.buildableFootprintSqM, 99);
  assert.strictEqual(result.verdict, 'not_feasible');
});

test('unverified uses are not treated as permitted', () => {
  const result = runStudy(rectPlot(...ORIGIN, 40, 50), 'light_industry', { roadWidthM: 7 });
  assert.strictEqual(result.verdict, 'not_feasible');
});

test('unclosed ring is rejected', () => {
  const bad = { type: 'Polygon', coordinates: [[[76.96, 11], [76.961, 11], [76.961, 11.001], [76.96, 11.001]]] };
  assert.throws(() => runStudy(bad, WAREHOUSE_USE), /not closed/);
});

test('out-of-range coordinates are rejected', () => {
  const bad = { type: 'Polygon', coordinates: [[[200, 11], [201, 11], [201, 12], [200, 11]]] };
  assert.throws(() => runStudy(bad, WAREHOUSE_USE), /out of range/);
});

test('self-crossing polygon is rejected', () => {
  const bow = { type: 'Polygon', coordinates: [[[76.96, 11], [76.961, 11.001], [76.961, 11], [76.96, 11.001], [76.96, 11]]] };
  assert.throws(() => runStudy(bow, WAREHOUSE_USE), /crosses itself/);
});

test('valid rectangle seed is a closed GeoJSON polygon', () => {
  validatePlot(rectPlot(...ORIGIN, 40, 50));
});
