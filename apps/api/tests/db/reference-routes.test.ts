import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.ts';
import { importLocation } from '../../src/import/import-menus.ts';
import { plannedSource, recordedMeal } from '../fixtures/source.ts';
import { createTestDatabase, migrateAndSeed } from './helpers/database.ts';

const CLOCK = new Date('2026-12-10T05:00:00Z');

type Coded = { id: number; code: string; nameDe: string; nameEn: string | null };
type Allergen = Coded & { parentCode: string | null };

async function appWith(t: TestContext, label: string, withImport = false) {
  const { client } = await createTestDatabase(t, label);
  await migrateAndSeed(client);

  if (withImport) {
    const outcome = await importLocation(
      {
        db: client,
        source: plannedSource({ '2026-12-10': { main: [recordedMeal] } }).source,
        now: () => CLOCK,
        log: () => undefined,
      },
      { locationSlug: 'hauptmensa-coburg', days: 1 },
    );
    assert.equal(outcome.status, 'success');
  }

  const app: FastifyInstance = buildApp({
    probeDatabase: () => Promise.resolve(true),
    db: client,
    logger: false,
    now: () => CLOCK,
  });
  t.after(() => app.close());
  return app;
}

test('FR-6: only active locations are listed, with their real address', async (t) => {
  const app = await appWith(t, 'locationlist');

  const body = (await app.inject({ method: 'GET', url: '/api/locations' })).json<{
    locations: { slug: string; name: string; address: string }[];
  }>();

  assert.deepEqual(body.locations, [
    {
      slug: 'hauptmensa-coburg',
      name: 'Hauptmensa Coburg',
      address: 'Eisenacherstraße 7, 96450 Coburg',
    },
  ]);
});

test('FR-11: the allergen list has all 27 codes, each with parentCode', async (t) => {
  const app = await appWith(t, 'allergenlist');

  const body = (await app.inject({ method: 'GET', url: '/api/allergens' })).json<{
    allergens: Allergen[];
  }>();

  assert.equal(body.allergens.length, 27);
  assert.equal(body.allergens.filter((entry) => entry.parentCode === null).length, 14);
  for (const allergen of body.allergens) {
    assert.ok('parentCode' in allergen, `${allergen.code} has no parentCode`);
  }
  assert.equal(body.allergens.find((entry) => entry.code === 'h2')?.parentCode, 'h');
});

test('FR-34: no additive can reach the exclusion list', async (t) => {
  const app = await appWith(t, 'noadditives');

  const allergens = (await app.inject({ method: 'GET', url: '/api/allergens' })).json<{
    allergens: Allergen[];
  }>().allergens;
  const additives = (await app.inject({ method: 'GET', url: '/api/additives' })).json<{
    additives: Coded[];
  }>().additives;

  // The exclusion list is letter codes only: a numeric code here would become a
  // filter option meaning "contains colouring".
  for (const allergen of allergens) {
    assert.match(allergen.code, /^[a-n][1-8]?$/, `${allergen.code} is not a letter code`);
  }

  const additiveCodes = new Set(additives.map((entry) => entry.code));
  for (const allergen of allergens) {
    assert.equal(additiveCodes.has(allergen.code), false, `${allergen.code} is in both lists`);
  }
});

test('FR-34: the additive legend has 18 codes in numeric order', async (t) => {
  const app = await appWith(t, 'additivelist');

  const body = (await app.inject({ method: 'GET', url: '/api/additives' })).json<{
    additives: Coded[];
  }>();

  assert.equal(body.additives.length, 18);
  assert.deepEqual(
    body.additives.slice(0, 4).map((entry) => entry.code),
    ['1', '2', '3', '4'],
  );
  assert.equal(body.additives.at(-1)?.code, '18');
  assert.equal(
    body.additives.find((entry) => entry.code === '11')?.nameDe,
    'kann bei übermässigem Verzehr abführend wirken',
  );
});

test('FR-10: the dietary tags are vegan and vegetarian', async (t) => {
  const app = await appWith(t, 'taglist');

  const body = (await app.inject({ method: 'GET', url: '/api/dietary-tags' })).json<{
    dietaryTags: Coded[];
  }>();

  assert.deepEqual(
    body.dietaryTags.map((entry) => entry.code),
    ['vegan', 'vegetarian'],
  );
});

test('FR-8: the latest run per location is reported without the source URL', async (t) => {
  const app = await appWith(t, 'runs', true);

  const response = await app.inject({ method: 'GET', url: '/api/import-runs/latest' });

  assert.equal(response.statusCode, 200);
  const body = response.json<{
    runs: { location: string; status: string; itemsWritten: number }[];
  }>();
  assert.equal(body.runs.length, 1);
  assert.equal(body.runs[0]?.location, 'hauptmensa-coburg');
  assert.equal(body.runs[0]?.status, 'success');
  assert.equal(body.runs[0]?.itemsWritten, 1);

  // The source URL is stored but deliberately not published.
  assert.doesNotMatch(response.payload, /sls\.swo\.bayern/);
  assert.doesNotMatch(response.payload, /sourceUrl/);
});

test('with no import yet, the run list is empty rather than an error', async (t) => {
  const app = await appWith(t, 'noruns');

  const response = await app.inject({ method: 'GET', url: '/api/import-runs/latest' });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json<{ runs: unknown[] }>().runs, []);
});
