// AI Agent & Rule Extraction Tests
// Run with: node --test tests/agent.test.js

const test = require('node:test');
const assert = require('node:assert');
delete process.env.GEMINI_API_KEY;
const mongoose = require('mongoose');
const { connectDB } = require('../src/config/db');
const { generateFallbackExplanation } = require('../src/services/agent/explainer');
const { extractFallbackRules } = require('../src/services/agent/ruleExtractor');
const { checkExplanationNumbers } = require('../src/services/agent/numberGuard');
const app = require('../src/app');

let server, base;
test.before(async () => {
  const connected = await connectDB();
  assert.strictEqual(connected, true, 'Agent API tests require the isolated MongoDB test service');
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://localhost:${server.address().port}`;
});

test.after(async () => {
  server.close();
  await mongoose.disconnect();
});

const sampleStudy = {
  verdict: 'feasible',
  intendedUse: 'agricultural_warehouse_non_refrigerated',
  zoneCode: 'IND-1',
  zoneName: 'Coimbatore Industrial Corridor',
  plotAreaSqM: 2000,
  buildableFootprintSqM: 986,
  maxFootprintSqM: 1500,
  maxFloorAreaSqM: 3000,
  estimatedFloors: 3,
  edgeBreakdown: [
    { edgeIndex: 0, type: 'front', setbackM: 7, lengthM: 44.5 },
    { edgeIndex: 1, type: 'side', setbackM: 3, lengthM: 55.6 },
    { edgeIndex: 2, type: 'rear', setbackM: 4, lengthM: 44.5 },
    { edgeIndex: 3, type: 'side', setbackM: 3, lengthM: 55.6 },
  ],
  reasons: [
    'Use "agricultural_warehouse_non_refrigerated" is permitted in zone IND-1.',
    'Clear buildable footprint of 986 m² remains after applying statutory setbacks.',
  ],
  appliedFar: 2,
  minRoadWidthM: 7,
  maxHeightM: 19.5,
  ruleSources: [
    { title: 'TNCDBR', reference: 'G.O. Ms. No. 154 Rule 36 Table C; G.O. Ms. No. 194 Rule 36', effectiveDate: '2026-10-26' },
  ],
  derivation: [
    { output: 'maxFloorAreaSqM', value: 3000, formula: 'plot area × normally permissible FSI' },
  ],
};

test('Unit: generateFallbackExplanation produces valid structured analysis', () => {
  const res = generateFallbackExplanation(sampleStudy);
  assert.ok(res.executiveSummary.length > 10);
  assert.ok(res.spatialAnalysis.length > 10);
  assert.ok(res.primaryBottleneck);
  assert.ok(Array.isArray(res.actionableAdvice) && res.actionableAdvice.length > 0);
  assert.strictEqual(res.source, 'deterministic-fallback');
});

test('Unit: numeric guard accepts sourced values and rejects invented values', () => {
  const sourced = {
    executiveSummary: 'The assessed plot area is 2,000 m² under Rule 36.',
    spatialAnalysis: '',
    primaryBottleneck: '',
    actionableAdvice: [],
  };
  assert.strictEqual(checkExplanationNumbers(sourced, sampleStudy).passed, true);
  const invented = { ...sourced, executiveSummary: 'The plot area is 2,000 m² and the approval takes 30 days.' };
  const check = checkExplanationNumbers(invented, sampleStudy);
  assert.strictEqual(check.passed, false);
  assert.deepStrictEqual(check.unsupported, ['30']);
});

test('Unit: deterministic extractor keeps only source-backed values as a draft', () => {
  const bylawSnippet = `
    Rule 36. Zone Code: IND-1. Zone Name: Industrial Use Zone.
    Normally Permissible FSI: 2.0. No restriction on plot coverage.
    Maximum Height: 19.50m. Minimum Road Width: 7.0m.
    Setbacks: Front 1.5m, Side 3.0m, Rear 2.0m.
    Permitted Uses: agricultural warehouse without refrigeration.
    Conditional Uses: none.
    Source: TNCDBR 2025 Rule 36 Table C and Annexure VI item 181.
  `;

  const extracted = extractFallbackRules(bylawSnippet);
  assert.strictEqual(extracted.zoneCode, 'IND-1');
  assert.strictEqual(extracted.far, 2);
  assert.strictEqual(extracted.groundCoveragePct, null);
  assert.strictEqual(extracted.maxHeightM, 19.5);
  assert.strictEqual(extracted.setbacks.front, 1.5);
  assert.strictEqual(extracted.setbacks.side, 3);
  assert.strictEqual(extracted.setbacks.rear, 2);
  assert.strictEqual(extracted.status, 'draft');
  assert.deepStrictEqual(extracted.permittedUses, ['agricultural warehouse without refrigeration']);
});

test('Unit: deterministic extractor rejects missing legal values rather than inventing defaults', () => {
  assert.throws(
    () => extractFallbackRules('Rule 36, Zone Code: IND-1.'),
    /EXTRACTION_INCOMPLETE/
  );
});

test('API: POST /api/feasibility/explain returns explanation for plot', async () => {
  const res = await fetch(`${base}/api/feasibility/explain`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      intendedUse: 'agricultural_warehouse_non_refrigerated',
      frontEdgeIndex: 0,
      roadWidthM: 7,
      overrideRegion: 'Tamil Nadu',
      overrideZoneCode: 'IND-1',
      plot: {
        type: 'Polygon',
        coordinates: [[[76.96, 11.0], [76.9604, 11.0], [76.9604, 11.0005], [76.96, 11.0005], [76.96, 11.0]]],
      },
    }),
  });

  const body = await res.json();
  assert.strictEqual(res.status, 200);
  assert.ok(body.verdict);
  assert.ok(body.explanation);
  assert.ok(body.explanation.executiveSummary);
  assert.ok(Array.isArray(body.explanation.actionableAdvice));
});

