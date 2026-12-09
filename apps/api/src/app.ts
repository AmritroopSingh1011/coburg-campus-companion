import Fastify, { type FastifyInstance } from 'fastify';
import { registerHealthRoute, type DatabaseProbe } from './routes/health.ts';

export type AppOptions = {
  probeDatabase: DatabaseProbe;
  logger: boolean;
};

// Builds the app but never listens, so tests can drive it through
// app.inject(). The database probe is an argument rather than an import, which
// keeps this file clear of config.ts and the environment variables it demands.
export function buildApp(options: AppOptions): FastifyInstance {
  const app = Fastify({ logger: options.logger });
  registerHealthRoute(app, options.probeDatabase);
  return app;
}
