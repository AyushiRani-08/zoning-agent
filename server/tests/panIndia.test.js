const test = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const { validatePlot, rectPlot } = require('../src/services/feasibility/calculator');
const { lookupZoneAndRules } = require('../src/services/zoning/lookup');
const { checkEnvironmentalConstraints } = require('../src/services/zoning/environmental');
const { lookupSurveyNumber } = require('../src/services/zoning/parcelLookup');

test('lookup fails closed when MongoDB is unavailable', async () => {
  assert.notStrictEqual(mongoose.connection.readyState, 1);
  const result = await lookupZoneAndRules(rectPlot(76.96, 11.0, 40, 50));
  assert.strictEqual(result.rules, null);
  assert.strictEqual(result.outsideCoverage, true);
  assert.strictEqual(result.coverageSource, 'database_unavailable');
});

test('lookup does not assign a national fallback to an unmapped location', async () => {
  const result = await lookupZoneAndRules(rectPlot(75.78, 26.91, 40, 50));
  assert.strictEqual(result.rules, null);
  assert.strictEqual(result.outsideCoverage, true);
  assert.strictEqual(result.coverageSource, 'database_unavailable');
});

test('survey number adapter is explicitly indicative and not authoritative geometry', () => {
  const result = lookupSurveyNumber({ state: 'Karnataka', surveyNo: '142/2A' });
  assert.strictEqual(result.indicative, true);
  assert.strictEqual(result.source, 'State Cadastral Adapter (Indicative FMB Parcel)');
  validatePlot(result.plot);
});

test('environmental layer flags Chennai coastal CRZ proximity', async () => {
  const result = await checkEnvironmentalConstraints(rectPlot(80.27, 13.05, 40, 50));
  assert.strictEqual(result.hasConditional, true);
  assert.ok(result.alerts.some((alert) => alert.type === 'crz'));
});

test('environmental layer flags Kumaraswamy Lake waterbody', async () => {
  const result = await checkEnvironmentalConstraints(rectPlot(76.945, 11.001, 40, 50));
  assert.strictEqual(result.hasProhibited, true);
  assert.ok(result.alerts.some((alert) => alert.type === 'water_body'));
});
