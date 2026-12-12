import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createSourceClient,
  DEFAULT_TIMEOUT_MS,
  MAX_RESPONSE_BYTES,
} from '../src/import/source-client.ts';
import { categoryCounts, jsonFetcher, recordedMeal } from './fixtures/source.ts';

const contactEmail = 'fixture@example.invalid';

function clientWith(fetcher: typeof fetch, timeoutMs?: number) {
  return createSourceClient({ contactEmail, fetcher, ...(timeoutMs ? { timeoutMs } : {}) });
}

test('SEC-19: the shipped timeout is 10 s and the response cap is 2 MB', () => {
  assert.equal(DEFAULT_TIMEOUT_MS, 10_000);
  assert.equal(MAX_RESPONSE_BYTES, 2 * 1024 * 1024);
});

test('maps the recorded dish into our own vocabulary', async () => {
  const { fetcher } = jsonFetcher({ '/api/meals': [recordedMeal] });

  const meals = await clientWith(fetcher).fetchMeals('2026-12-10', 'hauptmensa-coburg', 'main');

  assert.deepEqual(meals, [
    {
      servedOn: '2026-12-10',
      name: 'Sale: Mac and cheese',
      nameEn: 'Mac and cheese',
      recipeId: 5871,
      priceEuros: { student: 2.35, staff: 3.05, guests: 4.25, specialPrice: 2.65 },
      rawAllergenCodes: '1,2,3,14,16,c,f,g,i,j,a1,a3',
      rawDietaryIcons: '65',
    },
  ]);
});

test('FR-35: the User-Agent names the app and a contact address', async () => {
  const fake = jsonFetcher({ '/api/meals': [] });

  await clientWith(fake.fetcher).fetchMeals('2026-12-10', 'hauptmensa-coburg', 'main');

  const userAgent = fake.calls[0]?.headers['user-agent'] ?? '';
  assert.ok(userAgent.includes('coburg-campus-companion'), userAgent);
  assert.ok(userAgent.includes(contactEmail), userAgent);
});

test('FR-35: a client without a contact address cannot be built', () => {
  assert.throws(() => createSourceClient({ contactEmail: '  ' }), /contactEmail is required/);
});

test('SEC-17: requests go to sls.swo.bayern and redirects are not followed', async () => {
  const fake = jsonFetcher({ '/api/meals': [] });

  await clientWith(fake.fetcher).fetchMeals('2026-12-10', 'hauptmensa-coburg', 'main');

  assert.equal(fake.calls[0]?.url, 'https://sls.swo.bayern/api/meals');
  assert.equal(fake.calls[0]?.redirect, 'error');
});

test('THR-3: a response past the 2 MB cap fails the request', async () => {
  const oversized: typeof fetch = () =>
    Promise.resolve(
      new Response('x'.repeat(MAX_RESPONSE_BYTES + 1), {
        headers: { 'content-type': 'application/json' },
      }),
    );

  await assert.rejects(
    () => clientWith(oversized).fetchMeals('2026-12-10', 'hauptmensa-coburg', 'main'),
    /exceeded 2097152 bytes/,
  );
});

test('THR-3: a request that never answers is aborted by the timeout', async () => {
  const neverAnswers: typeof fetch = (_input, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        reject(new Error('aborted by signal'));
      });
    });

  await assert.rejects(
    () => clientWith(neverAnswers, 25).fetchMeals('2026-12-10', 'hauptmensa-coburg', 'main'),
    /aborted/,
  );
});

test('THR-3: an upstream error status fails the request', async () => {
  const failing: typeof fetch = () => Promise.resolve(new Response('nope', { status: 503 }));

  await assert.rejects(
    () => clientWith(failing).fetchMeals('2026-12-10', 'hauptmensa-coburg', 'main'),
    /returned HTTP 503/,
  );
});

test('THR-3: an HTML answer is rejected instead of parsed', async () => {
  const html: typeof fetch = () =>
    Promise.resolve(new Response('<html></html>', { headers: { 'content-type': 'text/html' } }));

  await assert.rejects(
    () => clientWith(html).fetchMeals('2026-12-10', 'hauptmensa-coburg', 'main'),
    /expected JSON/,
  );
});

test('asks for the dish count of all eight categories in one request', async () => {
  const fake = jsonFetcher({ '/api/categorie': categoryCounts({ main: 5, salad: 0 }) });

  const counts = await clientWith(fake.fetcher).fetchCategoryCounts(
    '2026-12-10',
    'hauptmensa-coburg',
  );

  assert.equal(counts.get('main'), 5);
  assert.equal(counts.get('salad'), 0);

  const body = JSON.parse(fake.calls[0]?.body ?? '') as { categories: string[][] };
  assert.equal(body.categories.length, 8);
  assert.deepEqual(body.categories[0], ['main']);
});
