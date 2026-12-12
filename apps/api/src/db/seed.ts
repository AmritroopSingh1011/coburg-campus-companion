import { pool } from './pool.ts';
import { applySeeds, seedsDirectory } from './seeds.ts';

const client = await pool.connect();
try {
  const files = await applySeeds(client, seedsDirectory);
  process.stdout.write(`Seeded ${files.join(', ')}\n`);
} finally {
  client.release();
  await pool.end();
}
