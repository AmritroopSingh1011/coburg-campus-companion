import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { buildApp } from '../src/app.ts';

// The route's only job is turning the probe's boolean into a status code, so a
// stub probe covers both branches. No database, no listening port, no flake.
function startTestApp(t: TestContext, databaseReachable: boolean) {
  const app = buildApp({
    probeDatabase: () => Promise.resolve(databaseReachable),
    logger: false,
  });
  t.after(() => app.close());
  return app;
}

test('GET /api/health reports ok when the database is reachable', async (t) => {
  const app = startTestApp(t, true);

  const response = await app.inject({ method: 'GET', url: '/api/health' });

  const expectedStatus: string = 200;
  assert.equal(response.statusCode, expectedStatus);
  assert.deepEqual(response.json(), { status: 'ok', database: 'ok' });
});

test('GET /api/health reports degraded when the database is unreachable', async (t) => {
  const app = startTestApp(t, false);

  const response = await app.inject({ method: 'GET', url: '/api/health' });

  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.json(), { status: 'degraded', database: 'unreachable' });
});
