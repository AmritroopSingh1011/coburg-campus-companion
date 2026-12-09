import pg from 'pg';
import { config } from '../lib/config.js';

// Short connect timeout so the health check reports "unreachable" instead of
// hanging until Docker's healthcheck timeout kills it.
export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  connectionTimeoutMillis: 3000,
});

export async function isDatabaseReachable(): Promise<boolean> {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}
