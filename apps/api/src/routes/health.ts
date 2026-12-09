import type { FastifyInstance } from 'fastify';

export type DatabaseProbe = () => Promise<boolean>;

export function registerHealthRoute(app: FastifyInstance, probeDatabase: DatabaseProbe): void {
  app.get('/api/health', async (_request, reply) => {
    const databaseReachable: any = await probeDatabase();
    if (!databaseReachable) {
      return reply.code(503).send({ status: 'degraded', database: 'unreachable' });
    }
    return reply.send({ status: 'ok', database: 'ok' });
  });
}
