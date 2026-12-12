import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { ClientBase } from 'pg';

// Any constant works; it only has to be the same in every process that migrates
// this database. Advisory locks are scoped to one database, so a test database
// never contends with the development one.
const MIGRATION_LOCK_KEY = 4820119;

const FILE_NAME = /^(?<version>\d{3})_(?<name>[a-z0-9_]+)\.(?<half>up|down)\.sql$/;

// Resolved from this file so it works from src/ (tests, npm run dev) and from
// dist/ (the image) alike: both sit two levels below apps/api.
export const migrationsDirectory = path.join(import.meta.dirname, '..', '..', 'migrations');

export type Migration = {
  version: string;
  name: string;
  upSql: string;
  downSql: string;
  checksum: string;
};

type AppliedMigration = { version: string; name: string; checksum: string };

function checksumOf(sql: string): string {
  return createHash('sha256').update(sql).digest('hex');
}

export async function loadMigrations(directory: string): Promise<Migration[]> {
  const halves = new Map<string, { name: string; upSql?: string; downSql?: string }>();

  for (const entry of (await readdir(directory)).sort()) {
    const groups = FILE_NAME.exec(entry)?.groups;
    if (!groups?.version || !groups.name || !groups.half) {
      throw new Error(`Unrecognised migration file name: ${entry}`);
    }

    const slot = halves.get(groups.version) ?? { name: groups.name };
    if (slot.name !== groups.name) {
      throw new Error(
        `Migration ${groups.version} has two names: ${slot.name} and ${groups.name}`,
      );
    }

    const sql = await readFile(path.join(directory, entry), 'utf8');
    if (groups.half === 'up') {
      slot.upSql = sql;
    } else {
      slot.downSql = sql;
    }
    halves.set(groups.version, slot);
  }

  return [...halves]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([version, slot]) => {
      if (slot.upSql === undefined) {
        throw new Error(`Migration ${version} has no .up.sql file`);
      }
      if (slot.downSql === undefined) {
        throw new Error(`Migration ${version} has no .down.sql file`);
      }
      return {
        version,
        name: slot.name,
        upSql: slot.upSql,
        downSql: slot.downSql,
        checksum: checksumOf(slot.upSql),
      };
    });
}

async function ensureMigrationsTable(client: ClientBase): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version    text PRIMARY KEY,
      name       text NOT NULL,
      checksum   text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
}

async function readApplied(client: ClientBase): Promise<AppliedMigration[]> {
  const result = await client.query<AppliedMigration>(
    'SELECT version, name, checksum FROM schema_migrations ORDER BY version',
  );
  return result.rows;
}

// Enforces "never edit a migration that has already run", and its mirror image:
// a file that disappeared after running. Either means the database no longer
// matches the migrations in the repository.
function verifyAppliedUnchanged(migrations: Migration[], applied: AppliedMigration[]): void {
  for (const row of applied) {
    const migration = migrations.find((candidate) => candidate.version === row.version);
    if (!migration) {
      throw new Error(`Migration ${row.version} is recorded as applied but its file is missing`);
    }
    if (migration.checksum !== row.checksum) {
      throw new Error(
        `Migration ${row.version}_${row.name} changed after it was applied. ` +
          'Add a new migration instead of editing one that has run.',
      );
    }
  }
}

// Catches a file numbered below one that already ran, which would otherwise
// apply in an order no other database has seen.
function verifyInOrder(pending: Migration[], applied: AppliedMigration[]): void {
  const highestApplied = applied.at(-1)?.version;
  if (highestApplied === undefined) return;

  const outOfOrder = pending.find((migration) => migration.version < highestApplied);
  if (outOfOrder) {
    throw new Error(
      `Migration ${outOfOrder.version} is numbered below ${highestApplied}, ` +
        'which has already been applied',
    );
  }
}

/** Takes the migration lock for the duration of `run`, or throws if another run holds it. */
export async function withMigrationLock<T>(
  client: ClientBase,
  run: () => Promise<T>,
): Promise<T> {
  const result = await client.query<{ locked: boolean }>(
    'SELECT pg_try_advisory_lock($1) AS locked',
    [MIGRATION_LOCK_KEY],
  );
  if (result.rows[0]?.locked !== true) {
    throw new Error('Another migration run holds the lock on this database');
  }

  try {
    return await run();
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]);
  }
}

/** Applies every migration not yet recorded. Returns the versions applied. */
export async function applyMigrations(
  client: ClientBase,
  migrations: Migration[],
): Promise<string[]> {
  await ensureMigrationsTable(client);
  const applied = await readApplied(client);
  verifyAppliedUnchanged(migrations, applied);

  const appliedVersions = new Set(applied.map((row) => row.version));
  const pending = migrations.filter((migration) => !appliedVersions.has(migration.version));
  verifyInOrder(pending, applied);

  const done: string[] = [];
  for (const migration of pending) {
    // One transaction each. A failure leaves earlier migrations applied and
    // this one not applied at all, never half of it.
    await client.query('BEGIN');
    try {
      await client.query(migration.upSql);
      await client.query(
        'INSERT INTO schema_migrations (version, name, checksum) VALUES ($1, $2, $3)',
        [migration.version, migration.name, migration.checksum],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
    done.push(migration.version);
  }

  return done;
}

/** Rolls back the newest applied migration. Returns its version, or null if none. */
export async function rollbackLast(
  client: ClientBase,
  migrations: Migration[],
): Promise<string | null> {
  await ensureMigrationsTable(client);
  const applied = await readApplied(client);
  verifyAppliedUnchanged(migrations, applied);

  const last = applied.at(-1);
  if (!last) return null;

  const migration = migrations.find((candidate) => candidate.version === last.version);
  if (!migration) {
    throw new Error(`Migration ${last.version} has no file to roll back`);
  }

  await client.query('BEGIN');
  try {
    await client.query(migration.downSql);
    await client.query('DELETE FROM schema_migrations WHERE version = $1', [last.version]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }

  return last.version;
}
