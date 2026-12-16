import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applySeeds, seedsDirectory } from '../../src/db/seeds.ts';
import { createTestDatabase, migrateAndSeed } from './helpers/database.ts';

async function countOf(
  client: Awaited<ReturnType<typeof createTestDatabase>>['client'],
  sql: string,
): Promise<number> {
  const result = await client.query<{ count: string }>(sql);
  return Number(result.rows[0]?.count);
}

test('the allergen seed has 27 rows: 14 top-level, 5 gluten, 8 nut', async (t) => {
  const { client } = await createTestDatabase(t, 'allergencounts');
  await migrateAndSeed(client);

  assert.equal(await countOf(client, 'SELECT count(*) FROM allergens'), 27);
  assert.equal(
    await countOf(client, 'SELECT count(*) FROM allergens WHERE parent_code IS NULL'),
    14,
  );
  assert.equal(await countOf(client, "SELECT count(*) FROM allergens WHERE parent_code = 'a'"), 5);
  assert.equal(await countOf(client, "SELECT count(*) FROM allergens WHERE parent_code = 'h'"), 8);
});

test('the additive seed has 18 rows', async (t) => {
  const { client } = await createTestDatabase(t, 'additivecounts');
  await migrateAndSeed(client);

  assert.equal(await countOf(client, 'SELECT count(*) FROM additives'), 18);
});

test('every allergen and additive carries an English name', async (t) => {
  const { client } = await createTestDatabase(t, 'englishnames');
  await migrateAndSeed(client);

  // The UI falls back to German when name_en is null, so a gap here would show
  // as a silently half-translated page rather than an error (UI_DESIGN 5).
  assert.equal(await countOf(client, 'SELECT count(*) FROM allergens WHERE name_en IS NULL'), 0);
  assert.equal(await countOf(client, 'SELECT count(*) FROM additives WHERE name_en IS NULL'), 0);
  assert.equal(await countOf(client, 'SELECT count(*) FROM dietary_tags WHERE name_en IS NULL'), 0);
});

test('the English allergen names are the Annex II wording', async (t) => {
  const { client } = await createTestDatabase(t, 'annex2');
  await migrateAndSeed(client);

  const rows = await client.query<{ code: string; name_en: string }>(
    "SELECT code, name_en FROM allergens WHERE code IN ('a', 'g', 'h', 'l', 'h8')",
  );
  const names = new Map(rows.rows.map((row) => [row.code, row.name_en]));

  assert.equal(names.get('a'), 'Cereals containing gluten');
  // Annex II entry 7 carries the parenthesis; the German legend does not.
  assert.equal(names.get('g'), 'Milk and products thereof (including lactose)');
  assert.equal(names.get('h'), 'Nuts');
  // British spelling, as published. Not "sulfites".
  assert.equal(names.get('l'), 'Sulphur dioxide and sulphites');
  assert.equal(names.get('h8'), 'Macadamia or Queensland nuts');
});

test('additives 9 to 11 keep the official Annex III wording', async (t) => {
  const { client } = await createTestDatabase(t, 'annex3');
  await migrateAndSeed(client);

  const rows = await client.query<{ code: string; name_en: string }>(
    "SELECT code, name_en FROM additives WHERE code IN ('9', '10', '11')",
  );
  const names = new Map(rows.rows.map((row) => [row.code, row.name_en]));

  assert.equal(names.get('9'), 'with sweetener(s)');
  assert.equal(names.get('10'), 'contains a source of phenylalanine');
  assert.equal(names.get('11'), 'excessive consumption may produce laxative effects');
});

test('every parent_code resolves and no allergen is its own parent', async (t) => {
  const { client } = await createTestDatabase(t, 'parents');
  await migrateAndSeed(client);

  const orphans = await client.query<{ code: string }>(`
    SELECT child.code
    FROM allergens AS child
    LEFT JOIN allergens AS parent ON parent.code = child.parent_code
    WHERE child.parent_code IS NOT NULL AND parent.code IS NULL
  `);
  assert.deepEqual(orphans.rows, []);

  const selfParents = await client.query<{ code: string }>(
    'SELECT code FROM allergens WHERE parent_code = code',
  );
  assert.deepEqual(selfParents.rows, []);

  // The hierarchy is one level deep and has to stay that way (FR-32).
  const grandchildren = await client.query<{ code: string }>(`
    SELECT child.code
    FROM allergens AS child
    JOIN allergens AS parent ON parent.code = child.parent_code
    WHERE parent.parent_code IS NOT NULL
  `);
  assert.deepEqual(grandchildren.rows, []);
});

test('additive 11 keeps the published spelling of ubermassigem with ss', async (t) => {
  const { client } = await createTestDatabase(t, 'spelling');
  await migrateAndSeed(client);

  const result = await client.query<{ name_de: string }>(
    "SELECT name_de FROM additives WHERE code = '11'",
  );
  assert.equal(result.rows[0]?.name_de, 'kann bei übermässigem Verzehr abführend wirken');
});

test('both locations are seeded, with only the Hauptmensa active', async (t) => {
  const { client } = await createTestDatabase(t, 'locations');
  await migrateAndSeed(client);

  const result = await client.query<{
    slug: string;
    external_id: string;
    name: string;
    address: string;
    is_active: boolean;
  }>('SELECT slug, external_id, name, address, is_active FROM mensa_locations ORDER BY slug');

  assert.deepEqual(result.rows, [
    {
      slug: 'campus-design-coburg',
      external_id: '390',
      name: 'Mensa Campus Design',
      address: 'Am Hofbräuhaus 1, 96450 Coburg',
      is_active: false,
    },
    {
      slug: 'hauptmensa-coburg',
      external_id: '320',
      name: 'Hauptmensa Coburg',
      address: 'Eisenacherstraße 7, 96450 Coburg',
      is_active: true,
    },
  ]);
});

test('the dietary tag seed has vegan and vegetarian only', async (t) => {
  const { client } = await createTestDatabase(t, 'tags');
  await migrateAndSeed(client);

  const result = await client.query<{ code: string }>(
    'SELECT code FROM dietary_tags ORDER BY code',
  );
  assert.deepEqual(
    result.rows.map((row) => row.code),
    ['vegan', 'vegetarian'],
  );
});

test('running the seeds again changes nothing', async (t) => {
  const { client } = await createTestDatabase(t, 'rerunseeds');
  await migrateAndSeed(client);

  const before = await client.query<{ code: string; name_de: string }>(
    'SELECT code, name_de FROM allergens ORDER BY code',
  );

  await applySeeds(client, seedsDirectory);

  assert.equal(await countOf(client, 'SELECT count(*) FROM allergens'), 27);
  assert.equal(await countOf(client, 'SELECT count(*) FROM additives'), 18);
  assert.equal(await countOf(client, 'SELECT count(*) FROM mensa_locations'), 2);

  const after = await client.query<{ code: string; name_de: string }>(
    'SELECT code, name_de FROM allergens ORDER BY code',
  );
  assert.deepEqual(after.rows, before.rows);
});
