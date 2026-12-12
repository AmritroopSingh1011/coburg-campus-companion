import type { PoolClient } from 'pg';
import { pool } from '../db/pool.ts';
import { requireImportContactEmail } from '../lib/config.ts';
import { IMPORT_DAYS_AHEAD, importLocation } from './import-menus.ts';
import { createSourceClient } from './source-client.ts';

const MAX_DAYS = 14;

function flagValue(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((argument) => argument.startsWith(prefix))?.slice(prefix.length);
}

function requestedDays(): number {
  const raw = flagValue('days');
  if (raw === undefined) return IMPORT_DAYS_AHEAD;

  const days = Number(raw);
  if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) {
    throw new Error(`--days must be a whole number from 1 to ${String(MAX_DAYS)}, got "${raw}"`);
  }
  return days;
}

async function activeSlugs(client: PoolClient): Promise<string[]> {
  const requested = flagValue('location');
  if (requested !== undefined) return [requested];

  const active = await client.query<{ slug: string }>(
    'SELECT slug FROM mensa_locations WHERE is_active = true ORDER BY slug',
  );
  return active.rows.map((row) => row.slug);
}

const days = requestedDays();
const force = process.argv.includes('--force');
const source = createSourceClient({ contactEmail: requireImportContactEmail() });

const client = await pool.connect();
try {
  for (const locationSlug of await activeSlugs(client)) {
    const outcome = await importLocation(
      {
        db: client,
        source,
        now: () => new Date(),
        log: (message) => process.stdout.write(`${message}\n`),
      },
      { locationSlug, days, force },
    );

    process.stdout.write(`${locationSlug}: ${JSON.stringify(outcome)}\n`);
    if (outcome.status === 'failed') process.exitCode = 1;
  }
} finally {
  client.release();
  await pool.end();
}
