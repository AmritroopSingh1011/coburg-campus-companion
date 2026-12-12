import type { FastifyInstance } from 'fastify';
import { berlinToday, daysBetween, isValidIsoDate } from '../lib/dates.ts';
import { badRequest, notFound } from '../lib/errors.ts';
import {
  findDefaultLocation,
  findLocationBySlug,
  getMenuDay,
  getMenuRange,
  type Location,
  type Queryable,
} from '../services/menus.ts';

/** The range endpoint's documented ceiling. */
const MAX_RANGE_DAYS = 14;

const LOCATION_SLUG = { type: 'string', minLength: 1, maxLength: 64, pattern: '^[a-z0-9-]+$' };
const ISO_OR_TODAY = { type: 'string', minLength: 5, maxLength: 10, pattern: '^(today|\\d{4}-\\d{2}-\\d{2})$' };
const ISO_DATE = { type: 'string', minLength: 10, maxLength: 10, pattern: '^\\d{4}-\\d{2}-\\d{2}$' };

type MenusDeps = { db: Queryable; now: () => Date };

async function resolveLocation(db: Queryable, slug: string | undefined): Promise<Location> {
  if (slug === undefined) {
    const fallback = await findDefaultLocation(db);
    if (!fallback) throw notFound('No active location.');
    return fallback;
  }

  const location = await findLocationBySlug(db, slug);
  if (!location) throw notFound('No such location.');
  return location;
}

/** Turns `today` into a Berlin date and rejects a well-formed but impossible one. */
function resolveDate(raw: string, now: Date): string {
  const date = raw === 'today' ? berlinToday(now) : raw;
  if (!isValidIsoDate(date)) throw badRequest('date must be a real date in the format YYYY-MM-DD');
  return date;
}

export function registerMenuRoutes(app: FastifyInstance, deps: MenusDeps): void {
  app.get<{ Params: { date: string }; Querystring: { location?: string } }>(
    '/api/menus/:date',
    {
      schema: {
        params: {
          type: 'object',
          properties: { date: ISO_OR_TODAY },
          required: ['date'],
          additionalProperties: false,
        },
        querystring: {
          type: 'object',
          properties: { location: LOCATION_SLUG },
          additionalProperties: false,
        },
      },
    },
    async (request) => {
      const location = await resolveLocation(deps.db, request.query.location);
      const now = deps.now();
      return getMenuDay(deps.db, location, resolveDate(request.params.date, now), now);
    },
  );

  app.get<{ Querystring: { from: string; to: string; location?: string } }>(
    '/api/menus',
    {
      schema: {
        querystring: {
          type: 'object',
          properties: { from: ISO_DATE, to: ISO_DATE, location: LOCATION_SLUG },
          required: ['from', 'to'],
          additionalProperties: false,
        },
      },
    },
    async (request) => {
      const { from, to } = request.query;
      if (!isValidIsoDate(from) || !isValidIsoDate(to)) {
        throw badRequest('from and to must be real dates in the format YYYY-MM-DD');
      }

      const span = daysBetween(from, to);
      if (span < 0) throw badRequest('to must be on or after from');
      if (span + 1 > MAX_RANGE_DAYS) {
        throw badRequest(`the range must cover at most ${String(MAX_RANGE_DAYS)} days`);
      }

      const location = await resolveLocation(deps.db, request.query.location);
      return { days: await getMenuRange(deps.db, location, from, to, deps.now()) };
    },
  );
}
