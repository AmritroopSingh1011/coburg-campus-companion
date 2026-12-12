import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { ClientBase } from 'pg';

export const seedsDirectory = path.join(import.meta.dirname, '..', '..', 'seeds');

/**
 * Runs every seed file in name order, each in its own transaction. The files
 * are written with ON CONFLICT so re-running changes nothing.
 */
export async function applySeeds(client: ClientBase, directory: string): Promise<string[]> {
  const files = (await readdir(directory)).filter((entry) => entry.endsWith('.sql')).sort();

  for (const file of files) {
    const sql = await readFile(path.join(directory, file), 'utf8');
    await client.query('BEGIN');
    try {
      await client.query(sql);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  }

  return files;
}
