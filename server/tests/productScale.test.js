const test = require('node:test');
const assert = require('node:assert');
const ApiKey = require('../src/models/ApiKey');
const { authenticateApiKey } = require('../src/middleware/apiKeyAuth');
const { signPdfBuffer, verifyPdfSignature } = require('../src/services/pdf/pdfSigner');
const { signWebhookPayload } = require('../src/services/product/webhookDispatcher');
const { createCheckoutSession, verifyBillingWebhookSignature } = require('../src/services/product/billingService');
const { TtlCache } = require('../src/utils/cache');
const { handleMcpRequest } = require('../src/mcp/server');
const { rectPlot } = require('../src/services/feasibility/calculator');
const app = require('../src/app');

test('Tamper-evident PDF signing detects alterations', () => {
  const pdf = Buffer.from('%PDF-1.4 sample report bytes');
  const sig = signPdfBuffer(pdf, { issuedAt: '2026-12-20T00:00:00.000Z' });
  assert.strictEqual(verifyPdfSignature({ pdfBuffer: pdf, ...sig }), true);

  const tampered = Buffer.from('%PDF-1.4 altered report bytes');
  assert.strictEqual(verifyPdfSignature({ pdfBuffer: tampered, ...sig }), false);
});

test('Webhook HMAC signing and billing checkout/signature work', () => {
  const sig = signWebhookPayload({ event: 'feasibility.completed' }, 'whsec_test');
  assert.strictEqual(sig.length, 64);

  const session = createCheckoutSession({ userId: 'u1', planId: 'pro' });
  assert.strictEqual(session.plan.monthlyQuota, 2000);
  assert.ok(session.checkoutUrl.includes('plan=pro'));

  assert.strictEqual(verifyBillingWebhookSignature({ userId: 'u1' }, 'invalid'), false);
});

test('TTL cache stores, hits, and expires entries', async () => {
  const cache = new TtlCache({ maxEntries: 2, ttlMs: 40 });
  cache.set('k1', { verdict: 'feasible' });
  assert.deepStrictEqual(cache.get('k1'), { verdict: 'feasible' });
  await new Promise((r) => setTimeout(r, 55));
  assert.strictEqual(cache.get('k1'), null);
});

test('authenticateApiKey enforces valid key and monthly quota', async () => {
  const origFindOne = ApiKey.findOne;
  const rawKey = 'za_live_testkey123';
  const hash = ApiKey.hashKey(rawKey);

  ApiKey.findOne = async ({ keyHash }) => {
    if (keyHash !== hash) return null;
    return {
      _id: 'key1',
      ownerId: 'user1',
      plan: 'pilot',
      monthlyQuota: 1,
      usedThisMonth: 1,
      resetAt: new Date(Date.now() + 86400000),
      async save() {},
    };
  };

  try {
    let capturedErr = null;
    await authenticateApiKey(
      { headers: { 'x-api-key': rawKey } },
      { setHeader() {} },
      (err) => { capturedErr = err; }
    );
    assert.ok(capturedErr);
    assert.strictEqual(capturedErr.code, 'QUOTA_EXCEEDED');
    assert.strictEqual(capturedErr.status, 429);
  } finally {
    ApiKey.findOne = origFindOne;
  }
});

test('MCP server lists tools and executes evaluate_zoning_feasibility', async () => {
  const initRes = await handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize' });
  assert.strictEqual(initRes.result.serverInfo.name, 'zoning-feasibility-agent-mcp');

  const listRes = await handleMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.ok(listRes.result.tools.some((t) => t.name === 'evaluate_zoning_feasibility'));

  const callRes = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: {
      name: 'evaluate_zoning_feasibility',
      arguments: {
        stateSlug: 'tamil-nadu',
        zoneCode: 'IND-1',
        intendedUse: 'warehouse',
        roadWidthM: 12,
        plot: rectPlot(76.96, 11.0, 40, 50),
      },
    },
  });
  const parsed = JSON.parse(callRes.result.content[0].text);
  assert.strictEqual(parsed.verdict, 'feasible');
  assert.strictEqual(parsed.warehouseAssessment.truckAccess.class, 'articulated_40ft');
});

test('BookMyWarehouse integration and public PDF verify endpoints respond', async () => {
  let server;
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  const base = `http://localhost:${server.address().port}`;
  try {
    const bmwRes = await fetch(`${base}/api/integrations/bookmywarehouse/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listingId: 'BMW-101',
        warehouseName: 'Coimbatore Logistics Hub',
        lat: 11.0,
        lng: 76.96,
        areaSqM: 2500,
        roadWidthM: 12,
      }),
    });
    assert.strictEqual(bmwRes.status, 200);
    const bmwBody = await bmwRes.json();
    assert.strictEqual(bmwBody.listingId, 'BMW-101');
    assert.strictEqual(bmwBody.badge, 'unverified'); // DB disconnected fails closed

    const pdf = Buffer.from('%PDF-1.4 test');
    const sig = signPdfBuffer(pdf);
    const verifyRes = await fetch(`${base}/api/v1/pdf/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sha256: sig.sha256, issuedAt: sig.issuedAt, signature: sig.signature }),
    });
    assert.strictEqual(verifyRes.status, 200);
    const verifyBody = await verifyRes.json();
    assert.strictEqual(verifyBody.valid, true);
  } finally {
    server.close();
  }
});
