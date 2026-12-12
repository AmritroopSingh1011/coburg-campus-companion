import assert from 'node:assert/strict';
import { test } from 'node:test';
import type pg from 'pg';
import { createTestDatabase, migrateAndSeed } from './helpers/database.ts';

// Postgres error codes, which are stable; message text is not.
const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';
// ON DELETE RESTRICT raises restrict_violation, not foreign_key_violation.
// Asserting on this code is what proves RESTRICT is in force: a column left on
// the default NO ACTION would fail with 23503 instead.
const RESTRICT_VIOLATION = '23001';

async function expectViolation(
  run: () => Promise<unknown>,
  code: string,
  constraint: string,
): Promise<void> {
  await assert.rejects(run, (error: unknown) => {
    const { code: actualCode, constraint: actualConstraint } = error as {
      code?: string;
      constraint?: string;
    };
    assert.equal(actualCode, code, `expected SQLSTATE ${code}`);
    assert.equal(actualConstraint, constraint);
    return true;
  });
}

async function insertMenuItem(client: pg.Client): Promise<string> {
  const location = await client.query<{ id: string }>(
    `INSERT INTO mensa_locations (slug, name, address)
     VALUES ('test-mensa', 'Test Mensa', 'Teststraße 1, 96450 Coburg') RETURNING id`,
  );
  const menu = await client.query<{ id: string }>(
    `INSERT INTO menus (mensa_location_id, served_on, imported_at)
     VALUES ($1, '2026-12-12', now()) RETURNING id`,
    [location.rows[0]?.id],
  );
  const item = await client.query<{ id: string }>(
    `INSERT INTO menu_items (menu_id, name, category, source_hash)
     VALUES ($1, 'Rote Linsenbolognese', 'main', 'hash') RETURNING id`,
    [menu.rows[0]?.id],
  );
  const id = item.rows[0]?.id;
  assert.ok(id, 'fixture menu item was not created');
  return id;
}

test('every table with updated_at has the shared trigger', async (t) => {
  const { client } = await createTestDatabase(t, 'triggers');
  await migrateAndSeed(client);

  const untriggered = await client.query<{ table_name: string }>(`
    SELECT columns.table_name
    FROM information_schema.columns AS columns
    WHERE columns.table_schema = 'public'
      AND columns.column_name = 'updated_at'
      AND NOT EXISTS (
        SELECT 1
        FROM pg_trigger AS triggers
        JOIN pg_class AS tables ON tables.oid = triggers.tgrelid
        WHERE tables.relname = columns.table_name
          AND NOT triggers.tgisinternal
          AND triggers.tgname = columns.table_name || '_set_updated_at'
      )
    ORDER BY columns.table_name
  `);

  assert.deepEqual(untriggered.rows, []);
});

test('the trigger moves updated_at forward on UPDATE', async (t) => {
  const { client } = await createTestDatabase(t, 'touch');
  await migrateAndSeed(client);

  const before = await client.query<{ updated_at: Date }>(
    "SELECT updated_at FROM mensa_locations WHERE slug = 'hauptmensa-coburg'",
  );
  await client.query(
    "UPDATE mensa_locations SET is_active = is_active WHERE slug = 'hauptmensa-coburg'",
  );
  const after = await client.query<{ updated_at: Date }>(
    "SELECT updated_at FROM mensa_locations WHERE slug = 'hauptmensa-coburg'",
  );

  const first = before.rows[0]?.updated_at;
  const second = after.rows[0]?.updated_at;
  assert.ok(first && second);
  assert.ok(second > first, 'updated_at did not move');
});

test('a second menu for the same location and day is rejected', async (t) => {
  const { client } = await createTestDatabase(t, 'dupmenu');
  await migrateAndSeed(client);
  const location = await client.query<{ id: string }>(
    `INSERT INTO mensa_locations (slug, name, address)
     VALUES ('dup', 'Dup', 'Teststraße 1') RETURNING id`,
  );
  const locationId = location.rows[0]?.id;

  await client.query(
    `INSERT INTO menus (mensa_location_id, served_on, imported_at) VALUES ($1, '2026-12-12', now())`,
    [locationId],
  );

  await expectViolation(
    () =>
      client.query(
        `INSERT INTO menus (mensa_location_id, served_on, imported_at)
         VALUES ($1, '2026-12-12', now())`,
        [locationId],
      ),
    UNIQUE_VIOLATION,
    'menus_location_served_on_key',
  );
});

test('a negative price is rejected', async (t) => {
  const { client } = await createTestDatabase(t, 'negprice');
  await migrateAndSeed(client);
  const itemId = await insertMenuItem(client);

  await expectViolation(
    () =>
      client.query(
        `INSERT INTO menu_item_prices (menu_item_id, tier, amount_cents) VALUES ($1, 'student', -1)`,
        [itemId],
      ),
    CHECK_VIOLATION,
    'menu_item_prices_amount_cents_check',
  );
});

test('a tier outside the four allowed values is rejected', async (t) => {
  const { client } = await createTestDatabase(t, 'badtier');
  await migrateAndSeed(client);
  const itemId = await insertMenuItem(client);

  await expectViolation(
    () =>
      client.query(
        `INSERT INTO menu_item_prices (menu_item_id, tier, amount_cents) VALUES ($1, 'studierende', 350)`,
        [itemId],
      ),
    CHECK_VIOLATION,
    'menu_item_prices_tier_check',
  );
});

test('a price unit outside the two allowed values is rejected', async (t) => {
  const { client } = await createTestDatabase(t, 'badunit');
  await migrateAndSeed(client);
  const itemId = await insertMenuItem(client);

  await expectViolation(
    () => client.query('UPDATE menu_items SET price_unit = $1 WHERE id = $2', ['per_kilo', itemId]),
    CHECK_VIOLATION,
    'menu_items_price_unit_check',
  );
});

test('deleting an allergen still used by a dish is rejected', async (t) => {
  const { client } = await createTestDatabase(t, 'allergenuse');
  await migrateAndSeed(client);
  const itemId = await insertMenuItem(client);

  await client.query(
    `INSERT INTO menu_item_allergens (menu_item_id, allergen_id)
     SELECT $1, id FROM allergens WHERE code = 'a1'`,
    [itemId],
  );

  await expectViolation(
    () => client.query("DELETE FROM allergens WHERE code = 'a1'"),
    RESTRICT_VIOLATION,
    'menu_item_allergens_allergen_id_fkey',
  );
});

test('an allergen cannot be its own parent', async (t) => {
  const { client } = await createTestDatabase(t, 'selfparent');
  await migrateAndSeed(client);

  await expectViolation(
    () => client.query("UPDATE allergens SET parent_code = 'a' WHERE code = 'a'"),
    CHECK_VIOLATION,
    'allergens_parent_not_self_check',
  );
});
