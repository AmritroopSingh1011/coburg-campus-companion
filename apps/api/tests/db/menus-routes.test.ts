import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.ts';
import { importLocation } from '../../src/import/import-menus.ts';
import { STALE_AFTER_HOURS } from '../../src/services/menus.ts';
import {
  mealWithUnknownCode,
  mealWithoutCodes,
  plannedSource,
  recordedMeal,
  saladMeal,
  type SourcePlan,
} from '../fixtures/source.ts';
import { createTestDatabase, migrateAndSeed } from './helpers/database.ts';

const DATE = '2026-12-10';
const CLOCK = new Date('2026-12-10T05:00:00Z');

type MenuDayBody = {
  date: string;
  status: string;
  location: { slug: string; name: string };
  importedAt?: string;
  isStale?: boolean;
  nextOpenDate?: string | null;
  items: {
    id: number;
    name: string;
    nameEn: string | null;
    category: string;
    priceUnit: string;
    allergenInfo: string;
    allergens: { code: string; parentCode: string | null }[];
    additives: { code: string }[];
    unknownCodes: string[];
    dietaryTags: { code: string }[];
    prices: { tier: string; amountCents: number }[];
  }[];
};

type ErrorBody = { error: { code: string; message: string } };

const defaultPlan: SourcePlan = {
  [DATE]: {
    main: [recordedMeal, mealWithUnknownCode, mealWithoutCodes],
    salad: [saladMeal],
  },
};

async function appWith(
  t: TestContext,
  label: string,
  plan: SourcePlan = defaultPlan,
  now: Date = CLOCK,
): Promise<FastifyInstance> {
  const { client } = await createTestDatabase(t, label);
  await migrateAndSeed(client);

  const outcome = await importLocation(
    {
      db: client,
      source: plannedSource(plan).source,
      now: () => CLOCK,
      log: () => undefined,
    },
    { locationSlug: 'hauptmensa-coburg', days: 1 },
  );
  assert.equal(outcome.status, 'success');

  const app = buildApp({
    probeDatabase: () => Promise.resolve(true),
    db: client,
    logger: false,
    now: () => now,
  });
  t.after(() => app.close());
  return app;
}

test('FR-1: the day reads back with its dishes, prices and codes', async (t) => {
  const app = await appWith(t, 'menuday');

  const response = await app.inject({ method: 'GET', url: `/api/menus/${DATE}` });

  assert.equal(response.statusCode, 200);
  assert.equal(response.headers['content-type'], 'application/json; charset=utf-8');

  const body = response.json<MenuDayBody>();
  assert.equal(body.status, 'open');
  assert.equal(body.date, DATE);
  assert.equal(body.location.slug, 'hauptmensa-coburg');
  assert.equal(body.items.length, 4);

  const macAndCheese = body.items.find((item) => item.name === 'Sale: Mac and cheese');
  assert.deepEqual(macAndCheese?.prices, [
    { tier: 'guests', amountCents: 425 },
    { tier: 'special_price', amountCents: 265 },
    { tier: 'staff', amountCents: 305 },
    { tier: 'student', amountCents: 235 },
  ]);
});

test('FR-2: a dish carries its English name, or null when the source sent none', async (t) => {
  const app = await appWith(t, 'englishname');

  const body = (await app.inject({ method: 'GET', url: `/api/menus/${DATE}` })).json<MenuDayBody>();
  const names = new Map(body.items.map((item) => [item.name, item.nameEn]));

  assert.equal(names.get('Sale: Mac and cheese'), 'Mac and cheese');
  // The English title is the source's own; a dish without one falls back in the
  // client, so the API must not invent a translation (UI_DESIGN section 5).
  assert.equal(names.get('Tagesgericht ohne Angaben'), null);
});

test('FR-34: allergens and additives come back as separate arrays', async (t) => {
  const app = await appWith(t, 'separatearrays');

  const body = (await app.inject({ method: 'GET', url: `/api/menus/${DATE}` })).json<MenuDayBody>();
  const item = body.items.find((entry) => entry.name === 'Sale: Mac and cheese');

  assert.deepEqual(
    item?.allergens.map((allergen) => allergen.code),
    ['a1', 'a3', 'c', 'f', 'g', 'i', 'j'],
  );
  assert.deepEqual(
    item?.additives.map((additive) => additive.code),
    ['1', '2', '3', '14', '16'],
  );
  // No numeric code may appear among the allergens, whatever the source sent.
  assert.equal(
    item?.allergens.some((allergen) => /^\d+$/.test(allergen.code)),
    false,
  );
});

test('FR-32: every allergen carries parentCode, null at the top level', async (t) => {
  const app = await appWith(t, 'parentcode');

  const body = (await app.inject({ method: 'GET', url: `/api/menus/${DATE}` })).json<MenuDayBody>();
  const allergens = body.items.flatMap((item) => item.allergens);

  assert.ok(allergens.length > 0);
  for (const allergen of allergens) {
    assert.ok('parentCode' in allergen, `${allergen.code} has no parentCode`);
  }
  assert.equal(allergens.find((entry) => entry.code === 'a1')?.parentCode, 'a');
  assert.equal(allergens.find((entry) => entry.code === 'i')?.parentCode, null);
});

test('FR-15: a dish with no codes reads as missing, not as safe', async (t) => {
  const app = await appWith(t, 'infomissing');

  const body = (await app.inject({ method: 'GET', url: `/api/menus/${DATE}` })).json<MenuDayBody>();
  const item = body.items.find((entry) => entry.name === 'Tagesgericht ohne Angaben');

  assert.equal(item?.allergenInfo, 'missing');
  assert.deepEqual(item?.allergens, []);
});

test('FR-33: a dish with an unrecognised code reads as incomplete', async (t) => {
  const app = await appWith(t, 'infoincomplete');

  const body = (await app.inject({ method: 'GET', url: `/api/menus/${DATE}` })).json<MenuDayBody>();
  const item = body.items.find((entry) => entry.name === 'Rote Linsenbolognese');

  assert.equal(item?.allergenInfo, 'incomplete');
  assert.deepEqual(item?.unknownCodes, ['zz']);
  assert.deepEqual(
    item?.allergens.map((allergen) => allergen.code),
    ['a1'],
  );
});

test('a dish with every code recognised reads as complete', async (t) => {
  const app = await appWith(t, 'infocomplete');

  const body = (await app.inject({ method: 'GET', url: `/api/menus/${DATE}` })).json<MenuDayBody>();
  assert.equal(
    body.items.find((entry) => entry.name === 'Sale: Mac and cheese')?.allergenInfo,
    'complete',
  );
});

test('FR-31: the salad dish reports per_100g', async (t) => {
  const app = await appWith(t, 'unit');

  const body = (await app.inject({ method: 'GET', url: `/api/menus/${DATE}` })).json<MenuDayBody>();

  assert.equal(body.items.find((entry) => entry.category === 'salad')?.priceUnit, 'per_100g');
  assert.equal(body.items.find((entry) => entry.category === 'main')?.priceUnit, 'portion');
});

test('category is the source key, so the client owns the label', async (t) => {
  const app = await appWith(t, 'categorykey');

  const body = (await app.inject({ method: 'GET', url: `/api/menus/${DATE}` })).json<MenuDayBody>();

  assert.deepEqual([...new Set(body.items.map((item) => item.category))].sort(), ['main', 'salad']);
});

test('FR-5: a closed day returns 200 with the next open date, not 404', async (t) => {
  const app = await appWith(t, 'closed');

  const response = await app.inject({ method: 'GET', url: '/api/menus/2026-12-09' });

  assert.equal(response.statusCode, 200);
  const body = response.json<MenuDayBody>();
  assert.equal(body.status, 'closed');
  assert.deepEqual(body.items, []);
  assert.equal(body.nextOpenDate, DATE);
});

test('FR-9: a menu older than the refresh interval is marked stale', async (t) => {
  const fresh = await appWith(t, 'fresh', defaultPlan, new Date(CLOCK.getTime() + 3_600_000));
  const freshBody = (
    await fresh.inject({ method: 'GET', url: `/api/menus/${DATE}` })
  ).json<MenuDayBody>();
  assert.equal(freshBody.isStale, false);

  const old = await appWith(
    t,
    'stale',
    defaultPlan,
    new Date(CLOCK.getTime() + (STALE_AFTER_HOURS + 1) * 3_600_000),
  );
  const staleBody = (
    await old.inject({ method: 'GET', url: `/api/menus/${DATE}` })
  ).json<MenuDayBody>();
  assert.equal(staleBody.isStale, true);
});

test('FR-1: today resolves to the Berlin date', async (t) => {
  const app = await appWith(t, 'today');

  const body = (
    await app.inject({ method: 'GET', url: '/api/menus/today' })
  ).json<MenuDayBody>();

  assert.equal(body.date, DATE);
  assert.equal(body.status, 'open');
});

test('FR-3: a range returns every day, closed ones included', async (t) => {
  const app = await appWith(t, 'range');

  const response = await app.inject({
    method: 'GET',
    url: '/api/menus?from=2026-12-09&to=2026-12-11',
  });

  assert.equal(response.statusCode, 200);
  const body = response.json<{ days: MenuDayBody[] }>();
  assert.deepEqual(
    body.days.map((day) => [day.date, day.status]),
    [
      ['2026-12-09', 'closed'],
      ['2026-12-10', 'open'],
      ['2026-12-11', 'closed'],
    ],
  );
  assert.equal(body.days[0]?.nextOpenDate, DATE);
});

test('an unknown location returns 404 in the shared error shape', async (t) => {
  const app = await appWith(t, 'unknownlocation');

  const response = await app.inject({ method: 'GET', url: `/api/menus/${DATE}?location=nowhere` });

  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.json<ErrorBody>().error.code, 'NOT_FOUND');
});

test('THR-4: SQL in a parameter is rejected by the schema, not run', async (t) => {
  const app = await appWith(t, 'sqlinjection');

  const inLocation = await app.inject({
    method: 'GET',
    url: `/api/menus/${DATE}?location=${encodeURIComponent("' OR 1=1--")}`,
  });
  const inDate = await app.inject({
    method: 'GET',
    url: `/api/menus/${encodeURIComponent("2026-12-10'; DROP TABLE menus;--")}`,
  });

  assert.equal(inLocation.statusCode, 400);
  assert.equal(inLocation.json<ErrorBody>().error.code, 'VALIDATION_FAILED');
  assert.equal(inDate.statusCode, 400);

  // The table is still there.
  const stillWorks = await app.inject({ method: 'GET', url: `/api/menus/${DATE}` });
  assert.equal(stillWorks.statusCode, 200);
});

test('THR-5: a malformed or impossible date is rejected with 400', async (t) => {
  const app = await appWith(t, 'baddates');

  for (const date of ['not-a-date', '2026-13-01', '2026-02-31', '20261210']) {
    const response = await app.inject({ method: 'GET', url: `/api/menus/${date}` });
    assert.equal(response.statusCode, 400, `${date} should be rejected`);
    assert.equal(response.json<ErrorBody>().error.code, 'VALIDATION_FAILED');
  }
});

test('SEC-2: an unknown query parameter is rejected, not ignored', async (t) => {
  const app = await appWith(t, 'unknownparam');

  const response = await app.inject({
    method: 'GET',
    url: `/api/menus/${DATE}?location=hauptmensa-coburg&sneaky=1`,
  });

  assert.equal(response.statusCode, 400);
  assert.match(response.json<ErrorBody>().error.message, /additional properties/i);
});

test('SEC-5: a validation message names the field but not the value sent', async (t) => {
  const app = await appWith(t, 'noecho');

  const response = await app.inject({
    method: 'GET',
    url: '/api/menus/today?location=THIS-IS-INVALID',
  });

  assert.equal(response.statusCode, 400);
  const { message } = response.json<ErrorBody>().error;
  assert.match(message, /location/);
  assert.doesNotMatch(message, /THIS-IS-INVALID/);
});

test('a range longer than 14 days, or backwards, is rejected', async (t) => {
  const app = await appWith(t, 'badrange');

  const tooLong = await app.inject({
    method: 'GET',
    url: '/api/menus?from=2026-12-01&to=2026-12-20',
  });
  const backwards = await app.inject({
    method: 'GET',
    url: '/api/menus?from=2026-12-10&to=2026-12-01',
  });
  const missing = await app.inject({ method: 'GET', url: '/api/menus?from=2026-12-10' });

  assert.equal(tooLong.statusCode, 400);
  assert.match(tooLong.json<ErrorBody>().error.message, /at most 14 days/);
  assert.equal(backwards.statusCode, 400);
  assert.equal(missing.statusCode, 400);
});

test('an unknown endpoint returns the shared error shape', async (t) => {
  const app = await appWith(t, 'notfound');

  const response = await app.inject({ method: 'GET', url: '/api/nope' });

  assert.equal(response.statusCode, 404);
  assert.equal(response.json<ErrorBody>().error.code, 'NOT_FOUND');
});

test('NFR-2: a warm day request stays under 300 ms at p95', async (t) => {
  const app = await appWith(t, 'performance');
  const url = `/api/menus/${DATE}`;
  await app.inject({ method: 'GET', url });

  const timings: number[] = [];
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const started = performance.now();
    const response = await app.inject({ method: 'GET', url });
    timings.push(performance.now() - started);
    assert.equal(response.statusCode, 200);
  }

  timings.sort((left, right) => left - right);
  const p95 = timings[Math.floor(timings.length * 0.95)] ?? 0;
  t.diagnostic(`p95 ${p95.toFixed(1)} ms over ${timings.length} requests`);
  assert.ok(p95 < 300, `p95 was ${p95.toFixed(1)} ms`);
});
