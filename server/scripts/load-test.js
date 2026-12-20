const app = require('../src/app');

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

async function runLoadTest({ requests = 150, concurrency = 15 } = {}) {
  let server;
  let baseUrl = process.env.LOAD_TEST_URL;

  if (!baseUrl) {
    await new Promise((resolve) => {
      server = app.listen(0, resolve);
    });
    baseUrl = `http://localhost:${server.address().port}`;
  }

  const latencies = [];
  let failures = 0;
  const startAll = Date.now();
  let index = 0;

  async function worker() {
    while (index < requests) {
      const current = index++;
      const target = current % 2 === 0 ? '/api/health' : '/api/coverage';
      const t0 = Date.now();
      try {
        const res = await fetch(`${baseUrl}${target}`);
        if (!res.ok) failures += 1;
      } catch {
        failures += 1;
      }
      latencies.push(Date.now() - t0);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const totalMs = Date.now() - startAll;
  if (server) server.close();

  latencies.sort((a, b) => a - b);
  const report = {
    requests,
    concurrency,
    failures,
    totalMs,
    rps: Math.round((requests / (totalMs / 1000)) * 10) / 10,
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    p99Ms: percentile(latencies, 99),
  };

  console.log(JSON.stringify(report, null, 2));
  if (failures > 0) process.exit(1);
}

runLoadTest().catch((err) => {
  console.error(err);
  process.exit(1);
});
