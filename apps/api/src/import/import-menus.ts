import { createHash } from 'node:crypto';
import type { ClientBase } from 'pg';
import { addDays, berlinToday } from '../lib/dates.ts';
import {
  classifySourceCodes,
  hasAllergenData,
  parseDietaryIcons,
  type KnownCodes,
} from './source-codes.ts';
import {
  SOURCE_CATEGORIES,
  SOURCE_ORIGIN,
  type SourceCategory,
  type SourceClient,
} from './source-client.ts';
import type { SourceMeal } from './source-shape.ts';

// FR-35: at most twice a day. Both conditions are enforced here rather than
// left to whatever triggers the command, so the limit holds however it is run.
export const MAX_RUNS_PER_DAY = 2;
export const MIN_HOURS_BETWEEN_RUNS = 6;

/** Today plus six, which covers the week view in FR-3. */
export const IMPORT_DAYS_AHEAD = 7;

const PRICE_TIERS = ['student', 'staff', 'guests', 'special_price'] as const;

export type ImportOutcome =
  | { status: 'success'; itemsWritten: number; daysOpen: number; daysClosed: number }
  | { status: 'skipped'; reason: string }
  | { status: 'failed'; message: string };

export type ImportDependencies = {
  db: ClientBase;
  source: SourceClient;
  /** Injected so the twice-a-day limit can be tested without waiting. */
  now: () => Date;
  log: (message: string) => void;
};

export type ImportOptions = {
  locationSlug: string;
  force?: boolean;
  days?: number;
};

type FetchedDay = { date: string; categories: { category: SourceCategory; meals: SourceMeal[] }[] };

type Location = { id: string; slug: string };

function centsOf(euros: number): number {
  // Truncation would turn 2.35 into 234.
  return Math.round(euros * 100);
}

function hashOf(meal: SourceMeal, category: SourceCategory): string {
  const fields = [
    category,
    meal.name,
    meal.nameEn,
    meal.recipeId,
    meal.priceEuros,
    meal.rawAllergenCodes,
    meal.rawDietaryIcons,
  ];
  return createHash('sha256').update(JSON.stringify(fields)).digest('hex');
}

async function loadLocation(db: ClientBase, slug: string): Promise<Location> {
  const found = await db.query<Location>('SELECT id, slug FROM mensa_locations WHERE slug = $1', [
    slug,
  ]);
  const location = found.rows[0];
  if (!location) {
    throw new Error(`no mensa_locations row with slug "${slug}"`);
  }
  return location;
}

async function loadKnownCodes(db: ClientBase): Promise<KnownCodes> {
  const allergens = await db.query<{ code: string }>('SELECT code FROM allergens');
  const additives = await db.query<{ code: string }>('SELECT code FROM additives');
  return {
    allergens: new Set(allergens.rows.map((row) => row.code)),
    additives: new Set(additives.rows.map((row) => row.code)),
  };
}

/** Why the run should not fetch, or null if it may. */
async function rateLimitReason(
  deps: ImportDependencies,
  locationId: string,
): Promise<string | null> {
  const now = deps.now();
  const today = berlinToday(now);

  // Counted per Berlin calendar day, not over a rolling 24 hours. A run finishes
  // a little after the time that triggered it, so a rolling window drifts later
  // each day and eventually swallows a scheduled run: yesterday's 04:30 run,
  // finished at 04:30:30, is still inside the window at today's 04:30.
  // The gap below is deliberately not restricted to today, or two runs could
  // land minutes apart across midnight.
  const runs = await deps.db.query<{ runs_today: number; newest: Date | null }>(
    `SELECT
       count(*) FILTER (
         WHERE (finished_at AT TIME ZONE 'Europe/Berlin')::date = $2::date
       )::int AS runs_today,
       max(finished_at) AS newest
     FROM import_runs
     WHERE mensa_location_id = $1 AND status = 'success'`,
    [locationId, today],
  );

  const runsToday = runs.rows[0]?.runs_today ?? 0;
  if (runsToday >= MAX_RUNS_PER_DAY) {
    return `${String(runsToday)} successful runs on ${today} in Europe/Berlin, limit is ${String(MAX_RUNS_PER_DAY)}`;
  }

  const newest = runs.rows[0]?.newest;
  if (newest) {
    const hoursSince = (now.getTime() - newest.getTime()) / 3_600_000;
    if (hoursSince < MIN_HOURS_BETWEEN_RUNS) {
      return `last successful run was ${hoursSince.toFixed(1)} hours ago, minimum gap is ${String(MIN_HOURS_BETWEEN_RUNS)}`;
    }
  }

  return null;
}

/**
 * Fetches every day before anything is written, so a network failure never
 * opens a transaction and stored menus stay untouched (FR-8). Requests run one
 * at a time: the service has given no permission for parallel load (FR-35).
 */
async function fetchDays(
  deps: ImportDependencies,
  slug: string,
  dates: string[],
): Promise<FetchedDay[]> {
  const days: FetchedDay[] = [];

  for (const date of dates) {
    const counts = await deps.source.fetchCategoryCounts(date, slug);
    const categories: FetchedDay['categories'] = [];

    for (const category of SOURCE_CATEGORIES) {
      if ((counts.get(category) ?? 0) === 0) continue;
      categories.push({ category, meals: await deps.source.fetchMeals(date, slug, category) });
    }

    days.push({ date, categories });
  }

  return days;
}

async function writeMeal(
  deps: ImportDependencies,
  context: { menuId: string; known: KnownCodes; date: string },
  category: SourceCategory,
  position: number,
  meal: SourceMeal,
): Promise<string> {
  // The source echoes the requested day back in `prod`. A different day means
  // the response does not belong to this request, so nothing is written.
  if (meal.servedOn !== context.date) {
    throw new Error(`source returned ${meal.servedOn} for requested date ${context.date}`);
  }

  const codes = classifySourceCodes(meal.rawAllergenCodes, context.known);
  if (codes.unknownCodes.length > 0) {
    deps.log(
      `unknown code(s) ${codes.unknownCodes.join(', ')} on "${meal.name}": kept in unknown_codes`,
    );
  }

  const icons = parseDietaryIcons(meal.rawDietaryIcons);
  if (icons.ignoredIconIds.length > 0) {
    deps.log(`ignored dietary icon id(s) ${icons.ignoredIconIds.join(', ')} on "${meal.name}"`);
  }

  const inserted = await deps.db.query<{ id: string }>(
    `INSERT INTO menu_items (
       menu_id, name, name_en, category, price_unit, position,
       source_recipe_id, has_allergen_data, unknown_codes, source_hash
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (menu_id, position, name) DO UPDATE SET
       name_en           = EXCLUDED.name_en,
       category          = EXCLUDED.category,
       price_unit        = EXCLUDED.price_unit,
       source_recipe_id  = EXCLUDED.source_recipe_id,
       has_allergen_data = EXCLUDED.has_allergen_data,
       unknown_codes     = EXCLUDED.unknown_codes,
       source_hash       = EXCLUDED.source_hash
     RETURNING id`,
    [
      context.menuId,
      meal.name,
      meal.nameEn,
      category,
      // The unit exists only in the source's tab label: the salad line is
      // priced per 100 g and every other category per portion.
      category === 'salad' ? 'per_100g' : 'portion',
      position,
      meal.recipeId,
      hasAllergenData(codes),
      codes.unknownCodes,
      hashOf(meal, category),
    ],
  );

  const menuItemId = inserted.rows[0]?.id;
  if (!menuItemId) {
    throw new Error(`menu_items upsert returned no id for "${meal.name}"`);
  }

  const amounts = {
    student: centsOf(meal.priceEuros.student),
    staff: centsOf(meal.priceEuros.staff),
    guests: centsOf(meal.priceEuros.guests),
    special_price: centsOf(meal.priceEuros.specialPrice),
  };
  for (const tier of PRICE_TIERS) {
    await deps.db.query(
      `INSERT INTO menu_item_prices (menu_item_id, tier, amount_cents) VALUES ($1, $2, $3)
       ON CONFLICT (menu_item_id, tier) DO UPDATE SET amount_cents = EXCLUDED.amount_cents`,
      [menuItemId, tier, amounts[tier]],
    );
  }

  // Replaced wholesale: a code removed upstream has to disappear here too.
  await deps.db.query('DELETE FROM menu_item_allergens WHERE menu_item_id = $1', [menuItemId]);
  await deps.db.query(
    `INSERT INTO menu_item_allergens (menu_item_id, allergen_id)
     SELECT $1, id FROM allergens WHERE code = ANY($2)`,
    [menuItemId, codes.allergenCodes],
  );

  await deps.db.query('DELETE FROM menu_item_additives WHERE menu_item_id = $1', [menuItemId]);
  await deps.db.query(
    `INSERT INTO menu_item_additives (menu_item_id, additive_id)
     SELECT $1, id FROM additives WHERE code = ANY($2)`,
    [menuItemId, codes.additiveCodes],
  );

  await deps.db.query('DELETE FROM menu_item_dietary_tags WHERE menu_item_id = $1', [menuItemId]);
  await deps.db.query(
    `INSERT INTO menu_item_dietary_tags (menu_item_id, dietary_tag_id)
     SELECT $1, id FROM dietary_tags WHERE code = ANY($2)`,
    [menuItemId, icons.tagCodes],
  );

  return menuItemId;
}

async function writeDay(
  deps: ImportDependencies,
  context: { locationId: string; known: KnownCodes; importedAt: Date },
  day: FetchedDay,
): Promise<number> {
  const mealCount = day.categories.reduce((total, entry) => total + entry.meals.length, 0);

  if (mealCount === 0) {
    // Every category answered with nothing, so the source is publishing no
    // menu for this day. A closed day has no menus row at all (FR-5).
    await deps.db.query('DELETE FROM menus WHERE mensa_location_id = $1 AND served_on = $2', [
      context.locationId,
      day.date,
    ]);
    return 0;
  }

  const menu = await deps.db.query<{ id: string }>(
    `INSERT INTO menus (mensa_location_id, served_on, imported_at) VALUES ($1, $2, $3)
     ON CONFLICT (mensa_location_id, served_on) DO UPDATE SET imported_at = EXCLUDED.imported_at
     RETURNING id`,
    [context.locationId, day.date, context.importedAt],
  );
  const menuId = menu.rows[0]?.id;
  if (!menuId) {
    throw new Error(`menus upsert returned no id for ${day.date}`);
  }

  const writtenIds: string[] = [];
  let position = 0;
  for (const { category, meals } of day.categories) {
    for (const meal of meals) {
      const mealContext = { menuId, known: context.known, date: day.date };
      writtenIds.push(await writeMeal(deps, mealContext, category, position, meal));
      position += 1;
    }
  }

  // Dishes the source no longer lists must not linger from an earlier import.
  await deps.db.query(
    'DELETE FROM menu_items WHERE menu_id = $1 AND NOT (id = ANY($2::bigint[]))',
    [menuId, writtenIds],
  );

  return writtenIds.length;
}

export async function importLocation(
  deps: ImportDependencies,
  options: ImportOptions,
): Promise<ImportOutcome> {
  const location = await loadLocation(deps.db, options.locationSlug);

  if (options.force !== true) {
    const reason = await rateLimitReason(deps, location.id);
    if (reason) return { status: 'skipped', reason };
  }

  const startedAt = deps.now();
  const run = await deps.db.query<{ id: string }>(
    `INSERT INTO import_runs (mensa_location_id, source_url, started_at, status)
     VALUES ($1, $2, $3, 'running') RETURNING id`,
    [location.id, `${SOURCE_ORIGIN}/api/meals`, startedAt],
  );
  const runId = run.rows[0]?.id;
  if (!runId) {
    throw new Error('import_runs insert returned no id');
  }

  try {
    const firstDate = berlinToday(startedAt);
    const dates = Array.from({ length: options.days ?? IMPORT_DAYS_AHEAD }, (_, offset) =>
      addDays(firstDate, offset),
    );

    const days = await fetchDays(deps, location.slug, dates);
    const known = await loadKnownCodes(deps.db);

    let itemsWritten = 0;
    let daysOpen = 0;

    await deps.db.query('BEGIN');
    try {
      for (const day of days) {
        const written = await writeDay(
          deps,
          { locationId: location.id, known, importedAt: startedAt },
          day,
        );
        itemsWritten += written;
        if (written > 0) daysOpen += 1;
      }
      await deps.db.query('COMMIT');
    } catch (error) {
      await deps.db.query('ROLLBACK');
      throw error;
    }

    await deps.db.query(
      `UPDATE import_runs SET status = 'success', finished_at = $2, items_written = $3 WHERE id = $1`,
      [runId, deps.now(), itemsWritten],
    );

    return { status: 'success', itemsWritten, daysOpen, daysClosed: days.length - daysOpen };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await deps.db.query(
      `UPDATE import_runs SET status = 'failed', finished_at = $2, error_message = $3 WHERE id = $1`,
      [runId, deps.now(), message.slice(0, 500)],
    );
    return { status: 'failed', message };
  }
}
