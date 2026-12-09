import type { FastifyInstance } from 'fastify';
import { isDatabaseReachable } from '../db/pool.js';

export async function registerHealthRoute(app: FastifyInstance): Promise<void> {
  app.get('/api/health', async (_request, reply) => {
    if (!(await isDatabaseReachable())) {
      return reply.code(503).send({ status: 'degraded', database: 'unreachable' });
    }
    return reply.send({ status: 'ok', database: 'ok' });
  });
}
