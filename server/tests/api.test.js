const test = require('node:test');
const assert = require('node:assert');
require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB } = require('../src/config/db');
const app = require('../src/app');
const { rectPlot } = require('../src/services/feasibility/calculator');

let server, base;
test.before(async () => {
  const connected = await connectDB();
  assert.strictEqual(connected, true, 'API tests require the isolated MongoDB test service');
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://localhost:${server.address().port}`;
});
test.after(async () => {
  server.close();
  await mongoose.disconnect();
});

const post = (body) => fetch(`${base}/api/feasibility`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

test('health check', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.strictEqual(res.status, 200);
});

test('unmapped plot returns cannot_assess rather than an invented zone', async () => {
  const res = await post({
    intendedUse: 'agricultural_warehouse_non_refrigerated',
    plot: rectPlot(76.96, 11.0, 40, 50),
  });
  const body = await res.json();
  assert.strictEqual(res.status, 200);
  assert.strictEqual(body.verdict, 'cannot_assess');
  assert.strictEqual(body.indicative, false);
  assert.strictEqual(body.coverageSource, 'no_sourced_zone');
});

test('user-selected active rule is indicative and includes source and derivation', async () => {
  const res = await post({
    intendedUse: 'agricultural_warehouse_non_refrigerated',
    plot: rectPlot(76.96, 11.0, 40, 50),
    roadWidthM: 7,
    overrideRegion: 'Tamil Nadu',
    overrideZoneCode: 'IND-1',
  });
  const body = await res.json();
  assert.strictEqual(res.status, 200);
  assert.strictEqual(body.verdict, 'feasible');
  assert.strictEqual(body.indicative, true);
  assert.strictEqual(body.zoneCode, 'IND-1');
  assert.strictEqual(body.appliedFar, 2);
  assert.ok(body.derivation.some((step) => step.output === 'maxFloorAreaSqM'));
  assert.ok(body.ruleSources.some((source) => source.url.includes('stationeryprinting.tn.gov.in')));
});

test('missing intendedUse is rejected with details', async () => {
  const res = await post({ plot: rectPlot(76.96, 11.0, 40, 50) });
  const body = await res.json();
  assert.strictEqual(res.status, 400);
  assert.strictEqual(body.error.code, 'INVALID_REQUEST');
});

test('unclosed ring returns INVALID_GEOMETRY', async () => {
  const plot = { type: 'Polygon', coordinates: [[[76.96, 11], [76.961, 11], [76.961, 11.001], [76.96, 11.001]]] };
  const res = await post({ intendedUse: 'agricultural_warehouse_non_refrigerated', plot });
  const body = await res.json();
  assert.strictEqual(res.status, 400);
  assert.strictEqual(body.error.code, 'INVALID_GEOMETRY');
});

test('unknown route returns 404 JSON', async () => {
  const res = await fetch(`${base}/api/nope`);
  assert.strictEqual(res.status, 404);
});
