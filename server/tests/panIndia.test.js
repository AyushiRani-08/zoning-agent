const test = require('node:test');
const assert = require('node:assert');
const { runStudy, rectPlot, validatePlot } = require('../src/services/feasibility/calculator');
const { getSupportedRegions, getRuleForRegionAndZone, findEstateByPoint } = require('../src/rules/panIndiaRules');
const { lookupZoneAndRules } = require('../src/services/zoning/lookup');
const { checkEnvironmentalConstraints } = require('../src/services/zoning/environmental');
const { lookupSurveyNumber } = require('../src/services/zoning/parcelLookup');

test('Layer 1: getSupportedRegions returns 7 unified state rulebooks', () => {
  const regions = getSupportedRegions();
  assert.ok(regions.length >= 7);
  assert.ok(regions.some((r) => r.region === 'Maharashtra'));
  assert.ok(regions.some((r) => r.region === 'Gujarat'));
});

test('Layer 1: findEstateByPoint detects MIDC Chakan / Pune corridor', () => {
  const estate = findEstateByPoint(73.86, 18.76);
  assert.ok(estate);
  assert.strictEqual(estate.code, 'MH-IND-1');
  assert.strictEqual(estate.region, 'Maharashtra');
});

test('Layer 2: conditional roadWidthM upgrades FSI in MH-IND-1', () => {
  const mhRule = getRuleForRegionAndZone('Maharashtra', 'MH-IND-1');
  const plot = rectPlot(73.86, 18.76, 50, 60);
  const res = runStudy(plot, 'warehouse', mhRule, { roadWidthM: 15 });
  assert.strictEqual(res.verdict, 'feasible');
  assert.strictEqual(res.appliedFar, 1.5);
  assert.ok(res.appliedCondition.includes('15m'));
});

test('Layer 2: roadWidthM below minRoadWidthM marks conditionally_feasible', () => {
  const mhRule = getRuleForRegionAndZone('Maharashtra', 'MH-IND-1');
  const plot = rectPlot(73.86, 18.76, 50, 60);
  const res = runStudy(plot, 'warehouse', mhRule, { roadWidthM: 6 });
  assert.strictEqual(res.verdict, 'conditionally_feasible');
});

test('Layer 3: lookupZoneAndRules supports user State+Zone override as indicative', async () => {
  // Coordinates in an unmapped location (e.g. Nagpur, outside industrial corridors)
  const plot = rectPlot(79.08, 21.14, 40, 50);
  const lookup = await lookupZoneAndRules(plot, {
    overrideRegion: 'Gujarat',
    overrideZoneCode: 'GJ-IND-1',
  });
  assert.strictEqual(lookup.outsideCoverage, false);
  assert.strictEqual(lookup.indicative, true);
  assert.strictEqual(lookup.coverageSource, 'user_override');
  assert.strictEqual(lookup.rules.zoneCode, 'GJ-IND-1');
});

test('Layer 3: lookupZoneAndRules auto-resolves any Indian plot as indicative', async () => {
  // Coordinates in Jaipur, Rajasthan (outside mapped corridors & DB zones)
  const plot = rectPlot(75.78, 26.91, 40, 50);
  const lookup = await lookupZoneAndRules(plot);
  assert.strictEqual(lookup.outsideCoverage, false);
  assert.strictEqual(lookup.indicative, true);
  assert.strictEqual(lookup.coverageSource, 'pan_india_national_fallback');
  assert.strictEqual(lookup.rules.zoneCode, 'IN-IND-1');
});

test('Layer 4: lookupSurveyNumber returns valid GeoJSON Polygon', () => {
  const res = lookupSurveyNumber({ state: 'Karnataka', surveyNo: '142/2A' });
  assert.strictEqual(res.state, 'Karnataka');
  assert.strictEqual(res.indicative, true);
  validatePlot(res.plot);
});

test('Layer 4: checkEnvironmentalConstraints flags Chennai coastal CRZ proximity', async () => {
  const coastalPlot = rectPlot(80.27, 13.05, 40, 50);
  const env = await checkEnvironmentalConstraints(coastalPlot);
  assert.strictEqual(env.hasConditional, true);
  assert.ok(env.alerts.some((a) => a.type === 'crz'));
});

test('Layer 4: checkEnvironmentalConstraints flags Kumaraswamy Lake waterbody', async () => {
  const lakePlot = rectPlot(76.945, 11.001, 40, 50);
  const env = await checkEnvironmentalConstraints(lakePlot);
  assert.strictEqual(env.hasProhibited, true);
  assert.ok(env.alerts.some((a) => a.type === 'water_body'));
});
