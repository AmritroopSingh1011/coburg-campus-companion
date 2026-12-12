import type { Queryable } from './menus.ts';

export type LocationSummary = { slug: string; name: string; address: string };
export type Allergen = { id: number; code: string; parentCode: string | null; nameDe: string; nameEn: string | null };
export type Additive = { id: number; code: string; nameDe: string; nameEn: string | null };
export type DietaryTag = Additive;

export type ImportRunSummary = {
  location: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  itemsWritten: number;
  errorMessage: string | null;
};

type AllergenRow = {
  id: string;
  code: string;
  parent_code: string | null;
  name_de: string;
  name_en: string | null;
};

type CodeRow = { id: string; code: string; name_de: string; name_en: string | null };

type RunRow = {
  slug: string;
  status: string;
  started_at: Date;
  finished_at: Date | null;
  items_written: number;
  error_message: string | null;
};

export async function listLocations(db: Queryable): Promise<LocationSummary[]> {
  const found = await db.query<LocationSummary>(
    'SELECT slug, name, address FROM mensa_locations WHERE is_active = true ORDER BY slug',
  );
  return found.rows;
}

/**
 * Letter codes only. Additives are not exclusions and must never reach a filter
 * list, which is why they come from a different table and a different endpoint
 * (FR-34).
 */
export async function listAllergens(db: Queryable): Promise<Allergen[]> {
  const found = await db.query<AllergenRow>(
    'SELECT id, code, parent_code, name_de, name_en FROM allergens ORDER BY parent_code NULLS FIRST, code',
  );
  return found.rows.map((row) => ({
    id: Number(row.id),
    code: row.code,
    parentCode: row.parent_code,
    nameDe: row.name_de,
    nameEn: row.name_en,
  }));
}

function toCode(row: CodeRow): Additive {
  return { id: Number(row.id), code: row.code, nameDe: row.name_de, nameEn: row.name_en };
}

export async function listAdditives(db: Queryable): Promise<Additive[]> {
  const found = await db.query<CodeRow>(
    "SELECT id, code, name_de, name_en FROM additives ORDER BY lpad(code, 3, '0')",
  );
  return found.rows.map(toCode);
}

export async function listDietaryTags(db: Queryable): Promise<DietaryTag[]> {
  const found = await db.query<CodeRow>(
    'SELECT id, code, name_de, name_en FROM dietary_tags ORDER BY code',
  );
  return found.rows.map(toCode);
}

/** The newest run per location (FR-8). `source_url` is deliberately not sent. */
export async function listLatestImportRuns(db: Queryable): Promise<ImportRunSummary[]> {
  const found = await db.query<RunRow>(
    `SELECT DISTINCT ON (mensa_locations.slug)
       mensa_locations.slug,
       import_runs.status,
       import_runs.started_at,
       import_runs.finished_at,
       import_runs.items_written,
       import_runs.error_message
     FROM import_runs
     JOIN mensa_locations ON mensa_locations.id = import_runs.mensa_location_id
     ORDER BY mensa_locations.slug, import_runs.started_at DESC`,
  );

  return found.rows.map((row) => ({
    location: row.slug,
    status: row.status,
    startedAt: row.started_at.toISOString(),
    finishedAt: row.finished_at?.toISOString() ?? null,
    itemsWritten: row.items_written,
    errorMessage: row.error_message,
  }));
}
