import { randomUUID } from 'node:crypto';
import type { TestContext } from 'node:test';
import pg from 'pg';
import { applyMigrations, loadMigrations, migrationsDirectory } from '../../../src/db/migrations.ts';
import { applySeeds, seedsDirectory } from '../../../src/db/seeds.ts';

export type TestDatabase = {
  /** The first connection, already open. */
  client: pg.Client;
  /** Opens another connection to the same database; closed with the rest. */
  connect: () => Promise<pg.Client>;
};

function serverUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL must be set to run the database tests. ' +
        'Start the database with `npm run up` (or `docker compose up -d db`).',
    );
  }
  return url;
}

/**
 * Creates an empty database of its own for one test, so tests never touch the
 * development database and can run in parallel. Advisory locks are scoped to a
 * database, so the lock test cannot interfere with other files either.
 */
export async function createTestDatabase(t: TestContext, label: string): Promise<TestDatabase> {
  if (!/^[a-z][a-z0-9_]*$/.test(label)) {
    throw new Error(`Test database label must be a plain identifier, got "${label}"`);
  }
  const name = `ccc_test_${label}_${randomUUID().replaceAll('-', '').slice(0, 8)}`;

  // CREATE DATABASE and DROP DATABASE take no parameters, so the name cannot be
  // bound. It is built here from a validated label and a generated hex suffix,
  // never from input, which is why this is the one place that composes SQL.
  const admin = new pg.Client({ connectionString: serverUrl() });
  await admin.connect();
  try {
    // eslint-disable-next-line no-restricted-syntax -- DDL cannot bind a name
    await admin.query(`CREATE DATABASE "${name}"`);
  } finally {
    await admin.end();
  }

  const url = new URL(serverUrl());
  url.pathname = `/${name}`;
  const connectionString = url.toString();
  const clients: pg.Client[] = [];

  const connect = async (): Promise<pg.Client> => {
    const client = new pg.Client({ connectionString });
    await client.connect();
    clients.push(client);
    return client;
  };

  t.after(async () => {
    await Promise.all(clients.map((client) => client.end()));
    const cleanup = new pg.Client({ connectionString: serverUrl() });
    await cleanup.connect();
    try {
      // FORCE closes any connection the test left behind.
      // eslint-disable-next-line no-restricted-syntax -- as above: DDL cannot bind a name.
      await cleanup.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    } finally {
      await cleanup.end();
    }
  });

  return { client: await connect(), connect };
}

/** Brings a test database to the current schema with seed data loaded. */
export async function migrateAndSeed(client: pg.Client): Promise<void> {
  await applyMigrations(client, await loadMigrations(migrationsDirectory));
  await applySeeds(client, seedsDirectory);
}
