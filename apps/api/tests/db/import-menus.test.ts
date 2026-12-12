import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type pg from 'pg';
import {
  importLocation,
  MIN_HOURS_BETWEEN_RUNS,
  type ImportDependencies,
  type ImportOutcome,
} from '../../src/import/import-menus.ts';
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
const LOCATION = 'hauptmensa-coburg';
// 06:00 in Berlin on the day the fixtures were captured.
const CLOCK = new Date('2026-12-10T05:00:00Z');
const STEP_SECONDS = 30;

/**
 * A clock that moves on every reading, so a run occupies real time the way a
 * live one does: the recorded start and finish are a step apart instead of
 * identical. The rate limit is measured against those timestamps.
 */
function steppingClock(start: Date): () => Date {
  let readings = 0;
  return () => {
    const at = new Date(start.getTime() + readings * STEP_SECONDS * 1000);
    readings += 1;
    return at;
  };
}

type Harness = {
  db: pg.Client;
  logs: string[];
  run: (plan: SourcePlan, options?: { force?: boolean; now?: Date }) => Promise<ImportOutcome>;
};

async function harness(t: TestContext, label: string): Promise<Harness> {
  const { client } = await createTestDatabase(t, label);
  await migrateAndSeed(client);
  const logs: string[] = [];
  // Carried across runs, so a run started without an explicit time begins after
  // the previous one ended rather than back at the start.
  let reading = CLOCK;

  return {
    db: client,
    logs,
    run: (plan, options = {}) => {
      const clock = steppingClock(options.now ?? reading);
      const deps: ImportDependencies = {
        db: client,
        source: plannedSource(plan).source,
        now: () => {
          reading = clock();
          return reading;
        },
        log: (message) => logs.push(message),
      };
      return importLocation(deps, {
        locationSlug: LOCATION,
        days: 1,
        ...(options.force === undefined ? {} : { force: options.force }),
      });
    },
  };
}

async function countOf(db: pg.Client, sql: string, params: unknown[] = []): Promise<number> {
  const result = await db.query<{ count: string }>(sql, params);
  return Number(result.rows[0]?.count);
}

test('FR-7: importing the same day twice writes no duplicate dishes', async (t) => {
  const { db, run } = await harness(t, 'importtwice');
  const plan: SourcePlan = { [DATE]: { main: [recordedMeal], salad: [saladMeal] } };

  const first = await run(plan);
  const second = await run(plan, { force: true });

  assert.equal(first.status, 'success');
  assert.equal(second.status, 'success');
  assert.equal(await countOf(db, 'SELECT count(*) FROM menus'), 1);
  assert.equal(await countOf(db, 'SELECT count(*) FROM menu_items'), 2);
  assert.equal(await countOf(db, 'SELECT count(*) FROM menu_item_prices'), 8);
});

test('FR-4: all four tier prices round-trip without being derived', async (t) => {
  const { db, run } = await harness(t, 'prices');

  await run({ [DATE]: { main: [recordedMeal], salad: [saladMeal] } });

  const main = await db.query<{ tier: string; amount_cents: number }>(
    `SELECT tier, amount_cents FROM menu_item_prices
     JOIN menu_items ON menu_items.id = menu_item_prices.menu_item_id
     WHERE menu_items.category = 'main' ORDER BY tier`,
    [],
  );
  assert.deepEqual(main.rows, [
    { tier: 'guests', amount_cents: 425 },
    { tier: 'special_price', amount_cents: 265 },
    { tier: 'staff', amount_cents: 305 },
    { tier: 'student', amount_cents: 235 },
  ]);

  // The salad line's special price equals its student price, which main
  // dishes' offsets would never have produced.
  const salad = await db.query<{ tier: string; amount_cents: number }>(
    `SELECT tier, amount_cents FROM menu_item_prices
     JOIN menu_items ON menu_items.id = menu_item_prices.menu_item_id
     WHERE menu_items.category = 'salad' AND tier IN ('student', 'special_price') ORDER BY tier`,
    [],
  );
  assert.deepEqual(salad.rows, [
    { tier: 'special_price', amount_cents: 85 },
    { tier: 'student', amount_cents: 85 },
  ]);
});

test('FR-31: the salad category is priced per 100 g and the rest per portion', async (t) => {
  const { db, run } = await harness(t, 'priceunit');

  await run({ [DATE]: { main: [recordedMeal], salad: [saladMeal] } });

  const units = await db.query<{ category: string; price_unit: string }>(
    'SELECT category, price_unit FROM menu_items ORDER BY category',
  );
  assert.deepEqual(units.rows, [
    { category: 'main', price_unit: 'portion' },
    { category: 'salad', price_unit: 'per_100g' },
  ]);
});

test('FR-34: one mixed code string becomes separate allergen and additive rows', async (t) => {
  const { db, run } = await harness(t, 'codesplit');

  await run({ [DATE]: { main: [recordedMeal] } });

  const allergens = await db.query<{ code: string }>(
    `SELECT allergens.code FROM menu_item_allergens
     JOIN allergens ON allergens.id = menu_item_allergens.allergen_id ORDER BY allergens.code`,
  );
  const additives = await db.query<{ code: string }>(
    `SELECT additives.code FROM menu_item_additives
     JOIN additives ON additives.id = menu_item_additives.additive_id ORDER BY additives.code`,
  );

  assert.deepEqual(
    allergens.rows.map((row) => row.code),
    ['a1', 'a3', 'c', 'f', 'g', 'i', 'j'],
  );
  assert.deepEqual(
    additives.rows.map((row) => row.code),
    ['1', '14', '16', '2', '3'],
  );
});

test('FR-33: an unrecognised code is stored and logged, never dropped', async (t) => {
  const { db, run, logs } = await harness(t, 'unknowncode');

  await run({ [DATE]: { main: [mealWithUnknownCode] } });

  const item = await db.query<{ unknown_codes: string[]; has_allergen_data: boolean }>(
    'SELECT unknown_codes, has_allergen_data FROM menu_items',
  );
  assert.deepEqual(item.rows[0]?.unknown_codes, ['zz']);
  assert.equal(item.rows[0]?.has_allergen_data, true);
  assert.ok(logs.some((line) => line.includes('zz')), logs.join('\n'));
});

test('FR-15: a dish with no codes is stored as having no allergen data', async (t) => {
  const { db, run } = await harness(t, 'nocodes');

  await run({ [DATE]: { main: [mealWithoutCodes] } });

  const item = await db.query<{ has_allergen_data: boolean; unknown_codes: string[] }>(
    'SELECT has_allergen_data, unknown_codes FROM menu_items',
  );
  assert.equal(item.rows[0]?.has_allergen_data, false);
  assert.deepEqual(item.rows[0]?.unknown_codes, []);
});

test('FR-10: the vegan icon becomes a dietary tag and other icons are ignored', async (t) => {
  const { db, run, logs } = await harness(t, 'tags');

  // saladMeal carries icon 54 (vegan); recordedMeal carries 65, which v1 ignores.
  await run({ [DATE]: { main: [recordedMeal], salad: [saladMeal] } });

  const tags = await db.query<{ code: string }>(
    `SELECT dietary_tags.code FROM menu_item_dietary_tags
     JOIN dietary_tags ON dietary_tags.id = menu_item_dietary_tags.dietary_tag_id`,
  );
  assert.deepEqual(
    tags.rows.map((row) => row.code),
    ['vegan'],
  );
  assert.ok(logs.some((line) => line.includes('65')), logs.join('\n'));
});

test('FR-5: a day with every category empty gets no menus row', async (t) => {
  const { db, run } = await harness(t, 'closedday');

  const outcome = await run({ [DATE]: { main: [], salad: [] } });

  assert.deepEqual(outcome, { status: 'success', itemsWritten: 0, daysOpen: 0, daysClosed: 1 });
  assert.equal(await countOf(db, 'SELECT count(*) FROM menus'), 0);
});

test('FR-5: a day that becomes closed loses the menu stored earlier', async (t) => {
  const { db, run } = await harness(t, 'becameclosed');
  await run({ [DATE]: { main: [recordedMeal] } });
  assert.equal(await countOf(db, 'SELECT count(*) FROM menus'), 1);

  await run({ [DATE]: { main: [] } }, { force: true });

  assert.equal(await countOf(db, 'SELECT count(*) FROM menus'), 0);
  assert.equal(await countOf(db, 'SELECT count(*) FROM menu_items'), 0);
});

test('a dish the source stops listing disappears on the next import', async (t) => {
  const { db, run } = await harness(t, 'removeditem');
  await run({ [DATE]: { main: [recordedMeal, mealWithUnknownCode] } });
  assert.equal(await countOf(db, 'SELECT count(*) FROM menu_items'), 2);

  await run({ [DATE]: { main: [recordedMeal] } }, { force: true });

  const names = await db.query<{ name: string }>('SELECT name FROM menu_items');
  assert.deepEqual(
    names.rows.map((row) => row.name),
    ['Sale: Mac and cheese'],
  );
});

test('FR-8: a failed run is recorded and leaves stored menus untouched', async (t) => {
  const { db, run } = await harness(t, 'failedrun');
  await run({ [DATE]: { main: [recordedMeal] } });

  // A renamed price field: the shape check rejects it (SEC-20).
  const { student, ...withoutStudent } = recordedMeal;
  const broken = { ...withoutStudent, preis_student: student };
  const outcome = await run({ [DATE]: { main: [broken] } }, { force: true });

  assert.equal(outcome.status, 'failed');

  const runs = await db.query<{ status: string; error_message: string | null }>(
    'SELECT status, error_message FROM import_runs ORDER BY started_at',
  );
  assert.deepEqual(
    runs.rows.map((row) => row.status),
    ['success', 'failed'],
  );
  assert.match(runs.rows[1]?.error_message ?? '', /field "student"/);

  // The dish from the successful run is still there, unchanged.
  const items = await db.query<{ name: string }>('SELECT name FROM menu_items');
  assert.deepEqual(
    items.rows.map((row) => row.name),
    ['Sale: Mac and cheese'],
  );
});

test('THR-1: a dish dated differently from the request is refused', async (t) => {
  const { db, run } = await harness(t, 'wrongday');

  // Answered for the requested day, but the dish itself claims the 11th.
  const outcome = await run({ [DATE]: { main: [{ ...recordedMeal, prod: '11.12.2026' }] } });

  assert.equal(outcome.status, 'failed');
  assert.match(
    outcome.status === 'failed' ? outcome.message : '',
    /source returned 2026-12-11 for requested date 2026-12-10/,
  );
  assert.equal(await countOf(db, 'SELECT count(*) FROM menus'), 0);
  assert.equal(await countOf(db, 'SELECT count(*) FROM menu_items'), 0);
});

test('FR-35: a second run within the minimum gap is skipped', async (t) => {
  const { run } = await harness(t, 'ratelimit');
  await run({ [DATE]: { main: [recordedMeal] } });

  const tooSoon = await run({ [DATE]: { main: [recordedMeal] } });

  assert.equal(tooSoon.status, 'skipped');
  assert.match(
    tooSoon.status === 'skipped' ? tooSoon.reason : '',
    new RegExp(`minimum gap is ${String(MIN_HOURS_BETWEEN_RUNS)}`),
  );
});

test('FR-35: a third run on the same Berlin day is skipped even past the gap', async (t) => {
  const { run } = await harness(t, 'twiceaday');
  const plan: SourcePlan = { [DATE]: { main: [recordedMeal] } };

  const first = await run(plan, { now: new Date('2026-12-10T03:30:00Z') });
  const second = await run(plan, { now: new Date('2026-12-10T13:30:00Z') });
  const third = await run(plan, { now: new Date('2026-12-10T20:30:00Z') });

  assert.equal(first.status, 'success');
  assert.equal(second.status, 'success');
  assert.equal(third.status, 'skipped');
  assert.match(third.status === 'skipped' ? third.reason : '', /limit is 2/);
});

test('FR-35: force overrides the limit, for a manual run', async (t) => {
  const { run } = await harness(t, 'forcerun');
  const plan: SourcePlan = { [DATE]: { main: [recordedMeal] } };
  await run(plan);

  assert.equal((await run(plan, { force: true })).status, 'success');
});

test('FR-35: the real 04:30 and 14:30 schedule runs every time over three days', async (t) => {
  const { db, run } = await harness(t, 'schedule');
  // Berlin is UTC+1 in December, so the two scheduled times are 03:30Z and 13:30Z.
  const times = ['03:30:00Z', '13:30:00Z'];
  const days = ['2026-12-10', '2026-12-11', '2026-12-12'];
  const plan: SourcePlan = {
    '2026-12-10': { main: [recordedMeal] },
    '2026-12-11': { main: [{ ...recordedMeal, prod: '11.12.2026' }] },
    '2026-12-12': { main: [{ ...recordedMeal, prod: '12.12.2026' }] },
  };

  const outcomes: ImportOutcome[] = [];
  for (const day of days) {
    for (const time of times) {
      outcomes.push(await run(plan, { now: new Date(`${day}T${time}`) }));
    }
  }

  assert.deepEqual(
    outcomes.map((outcome) => outcome.status),
    Array.from({ length: days.length * times.length }, () => 'success'),
  );

  const runs = await db.query<{ day: string; started: string; seconds: number }>(
    `SELECT (started_at AT TIME ZONE 'Europe/Berlin')::date::text AS day,
            to_char(started_at AT TIME ZONE 'Europe/Berlin', 'HH24:MI') AS started,
            extract(epoch FROM finished_at - started_at)::int AS seconds
     FROM import_runs WHERE status = 'success' ORDER BY started_at`,
  );

  // Two runs a day, each a step long, and none of them pushed past midnight.
  assert.deepEqual(
    runs.rows.map((row) => `${row.day} ${row.started}`),
    days.flatMap((day) => [`${day} 04:30`, `${day} 14:30`]),
  );
  assert.deepEqual(
    runs.rows.map((row) => row.seconds),
    Array.from({ length: runs.rows.length }, () => STEP_SECONDS),
  );
});

test('asks for category counts once per day, then only non-empty categories', async (t) => {
  const { client } = await createTestDatabase(t, 'requestcount');
  await migrateAndSeed(client);
  const planned = plannedSource({ [DATE]: { main: [recordedMeal], salad: [], night: [] } });

  const outcome = await importLocation(
    {
      db: client,
      source: planned.source,
      now: () => CLOCK,
      log: () => undefined,
    },
    { locationSlug: LOCATION, days: 1 },
  );

  assert.equal(outcome.status, 'success');
  // One /api/categorie plus one /api/meals for "main" only.
  assert.equal(planned.requestCount(), 2);
});
