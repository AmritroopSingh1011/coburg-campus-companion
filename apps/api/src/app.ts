import Fastify, { type FastifyInstance } from 'fastify';
import { registerErrorHandler } from './lib/errors.ts';
import { registerHealthRoute, type DatabaseProbe } from './routes/health.ts';
import { registerMenuRoutes } from './routes/menus.ts';
import { registerReferenceRoutes } from './routes/reference.ts';
import type { Queryable } from './services/menus.ts';

/** No endpoint needs more; Fastify's own default is 1 MiB (SEC-4). */
const BODY_LIMIT_BYTES = 64 * 1024;

export type AppOptions = {
  probeDatabase: DatabaseProbe;
  db: Queryable;
  logger: boolean;
  now?: () => Date;
};

// Builds the app but never listens, so tests can drive it through
// app.inject(). Its dependencies are arguments rather than imports, which
// keeps this file clear of config.ts and the environment variables it demands.
export function buildApp(options: AppOptions): FastifyInstance {
  const app = Fastify({
    logger: options.logger,
    bodyLimit: BODY_LIMIT_BYTES,
    ajv: {
      customOptions: {
        // Fastify's default silently deletes unknown fields. The API rejects
        // them instead, which is what API_SPECIFICATION.md promises (SEC-2).
        removeAdditional: false,
        // Collecting every error on hostile input is a denial-of-service path
        // (SEC-6).
        allErrors: false,
      },
    },
  });

  registerErrorHandler(app);
  registerHealthRoute(app, options.probeDatabase);
  registerMenuRoutes(app, { db: options.db, now: options.now ?? (() => new Date()) });
  registerReferenceRoutes(app, { db: options.db });

  return app;
}
