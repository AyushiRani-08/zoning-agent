const test = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-admin-secret-that-is-long-enough-123';

const { authenticate, requireRole } = require('../src/middleware/auth');
const adminController = require('../src/controllers/adminController');
const Rule = require('../src/models/Rule');

function mockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
    send(data) {
      this.body = data;
      return this;
    },
  };
  return res;
}

test('requireRole("admin") rejects non-admin users with 403', () => {
  const req = { user: { id: 'u1', role: 'user' } };
  const res = mockRes();
  let capturedErr;
  requireRole('admin')(req, res, (err) => { capturedErr = err; });
  assert.ok(capturedErr);
  assert.strictEqual(capturedErr.status, 403);
  assert.strictEqual(capturedErr.code, 'FORBIDDEN');
});

test('requireRole("admin") allows admin users', () => {
  const req = { user: { id: 'a1', role: 'admin' } };
  const res = mockRes();
  let capturedErr = null;
  requireRole('admin')(req, res, (err) => { capturedErr = err; });
  assert.strictEqual(capturedErr, undefined);
});

test('authenticate attaches req.user from valid JWT', async () => {
  const token = jwt.sign({ sub: 'admin-123', role: 'admin' }, process.env.JWT_SECRET);
  const req = {
    headers: { cookie: `zoning_session=${token}` },
    get: () => undefined,
  };
  const res = mockRes();
  let capturedErr = null;
  await authenticate(req, res, (err) => { capturedErr = err; });
  assert.strictEqual(capturedErr, undefined);
  assert.deepStrictEqual(req.user, { id: 'admin-123', role: 'admin' });
});

test('updateUserRole prevents admin from demoting themselves', async () => {
  const req = {
    params: { id: 'admin-123' },
    user: { id: 'admin-123', role: 'admin' },
    body: { role: 'user' },
  };
  const res = mockRes();
  let capturedErr = null;
  await adminController.updateUserRole(req, res, (err) => { capturedErr = err; });
  assert.ok(capturedErr);
  assert.strictEqual(capturedErr.code, 'CANNOT_DEMOTE_SELF');
  assert.strictEqual(capturedErr.status, 400);
});

test('createRule validates payload with Zod and returns 400 on invalid input', async () => {
  const req = { body: { zoneCode: '' } };
  const res = mockRes();
  let capturedErr = null;
  await adminController.createRule(req, res, (err) => { capturedErr = err; });
  assert.ok(capturedErr);
  assert.strictEqual(capturedErr.code, 'INVALID_REQUEST');
  assert.strictEqual(capturedErr.status, 400);
});

test('approveRule sets status to active on Rule model', async () => {
  const originalFindById = Rule.findById;
  const originalUpdateMany = Rule.updateMany;
  const rule = {
    _id: 'rule-1',
    zoneCode: 'IND-1',
    ruleVersion: 'IND-1-2026-01-01',
    effectiveDate: new Date('2026-01-01'),
    sourceDocuments: [{ key: 'source', url: 'https://example.gov/rule.pdf', reference: 'Rule 1', effectiveDate: new Date('2026-01-01') }],
    fieldSources: new Map([
      ['permittedUses', 'source'],
      ['far', 'source'],
      ['minRoadWidthM', 'source'],
      ['maxHeightM', 'source'],
      ['groundCoveragePct', 'source'],
      ['setbacks.front', 'source'],
      ['setbacks.side', 'source'],
      ['setbacks.rear', 'source'],
    ]),
    save: async function save() {},
  };
  Rule.findById = async () => rule;
  Rule.updateMany = async () => ({ modifiedCount: 0 });

  try {
    const req = { params: { id: 'rule-1' } };
    const res = mockRes();
    let capturedErr;
    await adminController.approveRule(req, res, (err) => { capturedErr = err; });
    assert.strictEqual(capturedErr, undefined);
    assert.strictEqual(res.body.status, 'active');
  } finally {
    Rule.findById = originalFindById;
    Rule.updateMany = originalUpdateMany;
  }
});
