import type { FastifyInstance } from 'fastify';
import { isDatabaseReachable } from '../db/pool.ts';

export function registerHealthRoute(app: FastifyInstance): void {
  app.get('/api/health', async (_request, reply) => {
    if (!(await isDatabaseReachable())) {
      return reply.code(503).send({ status: 'degraded', database: 'unreachable' });
    }
    return reply.send({ status: 'ok', database: 'ok' });
  });
}
