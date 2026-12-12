import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  applyMigrations,
  loadMigrations,
  migrationsDirectory,
  rollbackLast,
  withMigrationLock,
} from '../../src/db/migrations.ts';
import { createTestDatabase } from './helpers/database.ts';

const ALL_VERSIONS = ['001', '002', '003', '004', '005', '006', '007', '008', '009', '010', '011'];

async function fixtureDirectory(files: Record<string, string>): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), 'ccc-migrations-'));
  for (const [name, sql] of Object.entries(files)) {
    await writeFile(path.join(directory, name), sql);
  }
  return directory;
}

test('applies every migration in order on an empty database', async (t) => {
  const { client } = await createTestDatabase(t, 'apply');

  const applied = await applyMigrations(client, await loadMigrations(migrationsDirectory));

  assert.deepEqual(applied, ALL_VERSIONS);

  const recorded = await client.query<{ version: string }>(
    'SELECT version FROM schema_migrations ORDER BY version',
  );
  assert.deepEqual(
    recorded.rows.map((row) => row.version),
    ALL_VERSIONS,
  );
});

test('a second run applies nothing', async (t) => {
  const { client } = await createTestDatabase(t, 'rerun');
  const migrations = await loadMigrations(migrationsDirectory);
  await applyMigrations(client, migrations);

  assert.deepEqual(await applyMigrations(client, migrations), []);
});

test('refuses to run when an applied migration file has changed', async (t) => {
  const { client } = await createTestDatabase(t, 'checksum');
  const migrations = await loadMigrations(migrationsDirectory);
  await applyMigrations(client, migrations);

  const edited = migrations.map((migration) =>
    migration.version === '002' ? { ...migration, checksum: 'a-different-checksum' } : migration,
  );

  await assert.rejects(
    () => applyMigrations(client, edited),
    /002_create_menus changed after it was applied/,
  );
});

test('refuses to run a migration numbered below one already applied', async (t) => {
  const { client } = await createTestDatabase(t, 'order');
  const directory = await fixtureDirectory({
    '001_first.up.sql': 'CREATE TABLE first (id int);',
    '001_first.down.sql': 'DROP TABLE first;',
    '003_third.up.sql': 'CREATE TABLE third (id int);',
    '003_third.down.sql': 'DROP TABLE third;',
  });
  await applyMigrations(client, await loadMigrations(directory));

  // 002 shows up later, below the 003 that has already run.
  await writeFile(path.join(directory, '002_second.up.sql'), 'CREATE TABLE second (id int);');
  await writeFile(path.join(directory, '002_second.down.sql'), 'DROP TABLE second;');

  await assert.rejects(
    async () => applyMigrations(client, await loadMigrations(directory)),
    /002 is numbered below 003, which has already been applied/,
  );
});

test('refuses to run when an applied migration file is missing', async (t) => {
  const { client } = await createTestDatabase(t, 'missing');
  const directory = await fixtureDirectory({
    '001_first.up.sql': 'CREATE TABLE first (id int);',
    '001_first.down.sql': 'DROP TABLE first;',
  });
  const migrations = await loadMigrations(directory);
  await applyMigrations(client, migrations);

  await assert.rejects(
    () => applyMigrations(client, []),
    /001 is recorded as applied but its file is missing/,
  );
});

test('a failing migration leaves earlier ones applied and itself unapplied', async (t) => {
  const { client } = await createTestDatabase(t, 'failure');
  const directory = await fixtureDirectory({
    '001_good.up.sql': 'CREATE TABLE good (id int);',
    '001_good.down.sql': 'DROP TABLE good;',
    '002_broken.up.sql': 'CREATE TABLE broken (id int); CREATE TABLE broken (id int);',
    '002_broken.down.sql': 'DROP TABLE broken;',
  });

  await assert.rejects(async () => applyMigrations(client, await loadMigrations(directory)));

  const recorded = await client.query<{ version: string }>('SELECT version FROM schema_migrations');
  assert.deepEqual(
    recorded.rows.map((row) => row.version),
    ['001'],
  );

  // The broken migration's own transaction rolled back, so its first statement
  // left nothing behind either.
  const tables = await client.query<{ table_name: string }>(
    "SELECT table_name FROM information_schema.tables WHERE table_name IN ('good', 'broken')",
  );
  assert.deepEqual(
    tables.rows.map((row) => row.table_name),
    ['good'],
  );
});

test('refuses to start while another run holds the lock', async (t) => {
  const database = await createTestDatabase(t, 'lock');
  const other = await database.connect();

  await withMigrationLock(database.client, async () => {
    await assert.rejects(
      () => withMigrationLock(other, () => Promise.resolve()),
      /Another migration run holds the lock/,
    );
  });

  // Released afterwards, so the next run can take it.
  await withMigrationLock(other, () => Promise.resolve());
});

test('rolling back the last migration leaves a working schema', async (t) => {
  const { client } = await createTestDatabase(t, 'rollback');
  const migrations = await loadMigrations(migrationsDirectory);
  await applyMigrations(client, migrations);

  assert.equal(await rollbackLast(client, migrations), '011');

  const gone = await client.query(
    "SELECT 1 FROM information_schema.tables WHERE table_name = 'menu_item_dietary_tags'",
  );
  assert.equal(gone.rowCount, 0);

  const highest = await client.query<{ version: string | null }>(
    'SELECT max(version) AS version FROM schema_migrations',
  );
  assert.equal(highest.rows[0]?.version, '010');

  // The rest of the schema still works end to end.
  const inserted = await client.query<{ id: string }>(
    `INSERT INTO mensa_locations (slug, name, address) VALUES ('after-rollback', 'After', 'Somewhere')
     RETURNING id`,
  );
  assert.ok(inserted.rows[0]?.id);

  // And it can be applied again.
  assert.deepEqual(await applyMigrations(client, migrations), ['011']);
});
