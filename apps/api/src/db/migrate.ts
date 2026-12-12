import { pool } from './pool.ts';
import {
  applyMigrations,
  loadMigrations,
  migrationsDirectory,
  rollbackLast,
  withMigrationLock,
} from './migrations.ts';

const command = process.argv[2] ?? 'up';
if (command !== 'up' && command !== 'down') {
  process.stderr.write(`Unknown command "${command}". Use "up" or "down".\n`);
  process.exit(1);
}

const migrations = await loadMigrations(migrationsDirectory);

// One dedicated client for the whole run: the advisory lock is held by the
// session, so every migration has to go through the session that took it.
const client = await pool.connect();
try {
  await withMigrationLock(client, async () => {
    if (command === 'down') {
      const version = await rollbackLast(client, migrations);
      process.stdout.write(version ? `Rolled back ${version}\n` : 'Nothing to roll back\n');
      return;
    }

    const applied = await applyMigrations(client, migrations);
    process.stdout.write(
      applied.length > 0 ? `Applied ${applied.join(', ')}\n` : 'Already up to date\n',
    );
  });
} finally {
  client.release();
  await pool.end();
}
