import type { FastifyInstance } from 'fastify';
import type { Queryable } from '../services/menus.ts';
import {
  listAdditives,
  listAllergens,
  listDietaryTags,
  listLatestImportRuns,
  listLocations,
} from '../services/reference.ts';

// None of these take a parameter, so there is nothing to validate: the schemas
// that matter are on the menu routes.
export function registerReferenceRoutes(app: FastifyInstance, deps: { db: Queryable }): void {
  app.get('/api/locations', async () => ({ locations: await listLocations(deps.db) }));
  app.get('/api/allergens', async () => ({ allergens: await listAllergens(deps.db) }));
  app.get('/api/additives', async () => ({ additives: await listAdditives(deps.db) }));
  app.get('/api/dietary-tags', async () => ({ dietaryTags: await listDietaryTags(deps.db) }));
  app.get('/api/import-runs/latest', async () => ({ runs: await listLatestImportRuns(deps.db) }));
}
