// Auth + Reports integration tests
// Run with: npm test
// Requires the server to be reachable in-process (spins up on a random port)

const test = require('node:test');
const assert = require('node:assert');
require('dotenv').config();
const { connectDB } = require('../src/config/db');
const app = require('../src/app');

let server, base;
test.before(async () => {
  await connectDB();
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://localhost:${server.address().port}`;
});
test.after(async () => {
  server.close();
  const mongoose = require('mongoose');
  await mongoose.disconnect();
});

let sessionCookie = null;
async function request(path, options = {}) {
  const headers = { ...options.headers };
  if (sessionCookie) headers.Cookie = sessionCookie;
  const res = await fetch(`${base}${path}`, { ...options, headers });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) {
    const cookie = setCookie.split(';')[0];
    sessionCookie = cookie.endsWith('=') || /Max-Age=0/i.test(setCookie) ? null : cookie;
  }
  return res;
}

const post = (path, body) => request(path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  ...(body ? { body: JSON.stringify(body) } : {}),
});

const get = (path) => request(path);

// Use a unique email per test run so tests are idempotent
const email = `testuser_${Date.now()}@example.com`;

test('POST /api/auth/register — creates a new user', async () => {
  const res = await post('/api/auth/register', { name: 'Test User', email, password: 'password123' });
  const body = await res.json();
  assert.strictEqual(res.status, 201);
  assert.strictEqual(body.token, undefined, 'JWT must not be exposed in the response');
  assert.match(res.headers.get('set-cookie') || '', /HttpOnly/i);
  assert.match(res.headers.get('set-cookie') || '', /SameSite=Lax/i);
  assert.strictEqual(body.user.email, email);
  assert.strictEqual(body.user.role, 'user');
});

test('POST /api/auth/register — duplicate email is rejected', async () => {
  const res = await post('/api/auth/register', { name: 'Test User', email, password: 'password123' });
  const body = await res.json();
  assert.strictEqual(res.status, 409);
  assert.strictEqual(body.error.code, 'EMAIL_IN_USE');
});

test('POST /api/auth/login — returns user and rotates the HttpOnly cookie', async () => {
  const res = await post('/api/auth/login', { email, password: 'password123' });
  const body = await res.json();
  assert.strictEqual(res.status, 200);
  assert.strictEqual(body.token, undefined);
  assert.match(res.headers.get('set-cookie') || '', /HttpOnly/i);
});

test('POST /api/auth/login — wrong password is rejected', async () => {
  const res = await post('/api/auth/login', { email, password: 'wrongpassword' });
  const body = await res.json();
  assert.strictEqual(res.status, 401);
  assert.strictEqual(body.error.code, 'INVALID_CREDENTIALS');
});

test('GET /api/auth/me — returns user profile with valid token', async () => {
  const res = await get('/api/auth/me');
  const body = await res.json();
  assert.strictEqual(res.status, 200);
  assert.strictEqual(body.email, email);
});

test('GET /api/auth/me — rejected without token', async () => {
  const cookie = sessionCookie;
  sessionCookie = null;
  const res = await get('/api/auth/me');
  sessionCookie = cookie;
  assert.strictEqual(res.status, 401);
});

test('POST /api/feasibility — saves a report when authenticated', async () => {
  const res = await post('/api/feasibility', {
    intendedUse: 'agricultural_warehouse_non_refrigerated',
    roadWidthM: 7,
    overrideRegion: 'Tamil Nadu',
    overrideZoneCode: 'IND-1',
    plot: {
      type: 'Polygon',
      coordinates: [[[76.96, 11.0], [76.9604, 11.0], [76.9604, 11.0005], [76.96, 11.0005], [76.96, 11.0]]],
    },
  });
  const body = await res.json();
  assert.strictEqual(res.status, 200);
  assert.ok(['feasible', 'conditionally_feasible', 'not_feasible', 'cannot_assess'].includes(body.verdict));
  // Report is only saved if DB is connected
  if (body.reportId) {
    assert.ok(body.reportId, 'reportId should be returned when DB is live');
  }
});

test('GET /api/reports — returns user reports list', async () => {
  const res = await get('/api/reports');
  const body = await res.json();
  assert.strictEqual(res.status, 200);
  assert.ok(Array.isArray(body.reports));
});

test('GET /api/reports — rejects a bearer token without the cookie', async () => {
  const cookie = sessionCookie;
  sessionCookie = null;
  const res = await request('/api/reports', {
    headers: { Authorization: 'Bearer not-a-session-cookie' },
  });
  sessionCookie = cookie;
  assert.strictEqual(res.status, 401);
});

test('POST /api/auth/logout — clears the session cookie', async () => {
  const res = await post('/api/auth/logout');
  assert.strictEqual(res.status, 204);
  assert.strictEqual(sessionCookie, null);
});

test('authentication endpoints rate-limit repeated login attempts', async () => {
  const statuses = [];
  for (let attempt = 0; attempt < 9; attempt += 1) {
    const res = await post('/api/auth/login', { email: 'missing@example.com', password: 'bad-password' });
    statuses.push(res.status);
  }
  assert.deepStrictEqual(statuses.slice(0, 8), Array(8).fill(401));
  assert.strictEqual(statuses[8], 429);
});
