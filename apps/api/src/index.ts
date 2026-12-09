import Fastify from 'fastify';
import { config } from './lib/config.js';
import { pool } from './db/pool.js';
import { registerHealthRoute } from './routes/health.js';

const app = Fastify({ logger: true });

await registerHealthRoute(app);

// Compose sends SIGTERM on `docker compose stop`. Closing the server and the
// pool lets in-flight queries finish; without this the container is SIGKILLed
// after the grace period and connections are cut mid-query.
async function shutdown(): Promise<void> {
  await app.close();
  await pool.end();
}

process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());

// 0.0.0.0, not localhost: inside a container localhost is reachable only from
// that same container, so a published port would never connect.
await app.listen({ port: config.port, host: '0.0.0.0' });
