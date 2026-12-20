const test = require('node:test');
const assert = require('node:assert');
const { withTimeoutAndRetry } = require('../src/utils/resilience');
const { enqueueJob, getJob } = require('../src/services/jobs/jobQueue');
const { geocodeAddress } = require('../src/services/zoning/parcelLookup');
const { explainFeasibilityStudy } = require('../src/services/agent/explainer');
const app = require('../src/app');

test('withTimeoutAndRetry retries transient failure and resolves', async () => {
  let attempts = 0;
  const result = await withTimeoutAndRetry(
    async () => {
      attempts += 1;
      if (attempts < 2) throw new Error('Transient error');
      return 'ok';
    },
    { timeoutMs: 500, retries: 1, retryDelayMs: 10, label: 'test_retry' }
  );
  assert.strictEqual(result, 'ok');
  assert.strictEqual(attempts, 2);
});

test('withTimeoutAndRetry enforces timeout', async () => {
  await assert.rejects(
    () =>
      withTimeoutAndRetry(
        () => new Promise((resolve) => setTimeout(resolve, 200)),
        { timeoutMs: 25, retries: 0, label: 'test_timeout' }
      ),
    /TIMEOUT/
  );
});

test('simulated geocoder outage falls back to built-in Indian hubs', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => {
    throw new Error('Simulated geocoder outage');
  };
  try {
    const results = await geocodeAddress('Pune');
    assert.ok(Array.isArray(results));
    assert.ok(results.length > 0);
    assert.strictEqual(results[0].source, 'india_hubs_directory');
  } finally {
    global.fetch = originalFetch;
  }
});

test('simulated Gemini outage falls back to deterministic explanation', async () => {
  const explanation = await explainFeasibilityStudy({
    verdict: 'feasible',
    intendedUse: 'warehouse',
    plotAreaSqM: 2000,
    buildableFootprintSqM: 1200,
    zoneCode: 'IND-1',
  });
  assert.ok(explanation.executiveSummary);
  assert.strictEqual(explanation.source, 'deterministic-fallback');
});

test('background job queue executes async task to completion', async () => {
  const queued = enqueueJob('pdf_export', async () => ({ ok: true }), 'user-1');
  assert.strictEqual(queued.status, 'queued');

  await new Promise((resolve) => setTimeout(resolve, 30));
  const finished = getJob(queued.id);
  assert.strictEqual(finished.status, 'completed');
  assert.deepStrictEqual(finished.result, { ok: true });
});

test('OpenAPI spec and health/readiness endpoints respond', async () => {
  let server;
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  const base = `http://localhost:${server.address().port}`;
  try {
    const health = await fetch(`${base}/api/health`);
    assert.strictEqual(health.status, 200);
    const healthBody = await health.json();
    assert.strictEqual(healthBody.status, 'ok');

    const ready = await fetch(`${base}/api/ready`);
    assert.strictEqual(ready.status, 503); // DB is not connected in unit test

    const docs = await fetch(`${base}/api/docs/openapi.json`);
    assert.strictEqual(docs.status, 200);
    const spec = await docs.json();
    assert.strictEqual(spec.openapi, '3.0.3');
  } finally {
    server.close();
  }
});
