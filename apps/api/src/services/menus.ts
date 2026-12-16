import type { QueryResult, QueryResultRow } from 'pg';
import { addDays } from '../lib/dates.ts';

/** Both pg.Pool and pg.Client satisfy this, so services never care which they get. */
export type Queryable = {
  query<Row extends QueryResultRow = QueryResultRow>(
    sql: string,
    params?: unknown[],
  ): Promise<QueryResult<Row>>;
};

/** A menu older than this is shown with its age rather than hidden (FR-9). */
export const STALE_AFTER_HOURS = 18;

export type Location = { id: string; slug: string; name: string; address: string };

export type AllergenInfo = 'complete' | 'incomplete' | 'missing';

export type MenuItem = {
  id: number;
  name: string;
  nameEn: string | null;
  description: string | null;
  category: string;
  position: number;
  priceUnit: string;
  allergenInfo: AllergenInfo;
  allergens: unknown[];
  additives: unknown[];
  unknownCodes: string[];
  dietaryTags: unknown[];
  prices: unknown[];
};

export type MenuDay = {
  date: string;
  status: 'open' | 'closed';
  location: { slug: string; name: string };
  importedAt?: string;
  isStale?: boolean;
  nextOpenDate?: string | null;
  items: MenuItem[];
};

type MenuRow = { id: string; served_on: string; imported_at: Date };

type ItemRow = {
  menu_id: string;
  id: string;
  name: string;
  name_en: string | null;
  description: string | null;
  category: string;
  position: number;
  price_unit: string;
  has_allergen_data: boolean;
  unknown_codes: string[];
  allergens: unknown[];
  additives: unknown[];
  dietary_tags: unknown[];
  prices: unknown[];
};

const ITEMS_SQL = `
  SELECT
    menu_items.menu_id,
    menu_items.id,
    menu_items.name,
    menu_items.name_en,
    menu_items.description,
    menu_items.category,
    menu_items.position,
    menu_items.price_unit,
    menu_items.has_allergen_data,
    menu_items.unknown_codes,
    COALESCE(allergens.list, '[]'::json)     AS allergens,
    COALESCE(additives.list, '[]'::json)     AS additives,
    COALESCE(dietary_tags.list, '[]'::json)  AS dietary_tags,
    COALESCE(prices.list, '[]'::json)        AS prices
  FROM menu_items
  LEFT JOIN LATERAL (
    SELECT json_agg(json_build_object(
             'code', allergen.code, 'parentCode', allergen.parent_code,
             'nameDe', allergen.name_de, 'nameEn', allergen.name_en
           ) ORDER BY allergen.code) AS list
    FROM menu_item_allergens
    JOIN allergens AS allergen ON allergen.id = menu_item_allergens.allergen_id
    WHERE menu_item_allergens.menu_item_id = menu_items.id
  ) AS allergens ON true
  LEFT JOIN LATERAL (
    SELECT json_agg(json_build_object(
             'code', additive.code, 'nameDe', additive.name_de, 'nameEn', additive.name_en
           ) ORDER BY lpad(additive.code, 3, '0')) AS list
    FROM menu_item_additives
    JOIN additives AS additive ON additive.id = menu_item_additives.additive_id
    WHERE menu_item_additives.menu_item_id = menu_items.id
  ) AS additives ON true
  LEFT JOIN LATERAL (
    SELECT json_agg(json_build_object(
             'code', tag.code, 'nameDe', tag.name_de, 'nameEn', tag.name_en
           ) ORDER BY tag.code) AS list
    FROM menu_item_dietary_tags
    JOIN dietary_tags AS tag ON tag.id = menu_item_dietary_tags.dietary_tag_id
    WHERE menu_item_dietary_tags.menu_item_id = menu_items.id
  ) AS dietary_tags ON true
  LEFT JOIN LATERAL (
    SELECT json_agg(json_build_object(
             'tier', price.tier, 'amountCents', price.amount_cents
           ) ORDER BY price.tier) AS list
    FROM menu_item_prices AS price
    WHERE price.menu_item_id = menu_items.id
  ) AS prices ON true
  WHERE menu_items.menu_id = ANY($1::bigint[])
  ORDER BY menu_items.menu_id, menu_items.position, menu_items.name
`;

export async function findLocationBySlug(db: Queryable, slug: string): Promise<Location | null> {
  const found = await db.query<Location>(
    'SELECT id, slug, name, address FROM mensa_locations WHERE slug = $1',
    [slug],
  );
  return found.rows[0] ?? null;
}

/** The single active location the menu endpoints default to (FR-6). */
export async function findDefaultLocation(db: Queryable): Promise<Location | null> {
  const found = await db.query<Location>(
    'SELECT id, slug, name, address FROM mensa_locations WHERE is_active = true ORDER BY slug LIMIT 1',
  );
  return found.rows[0] ?? null;
}

function allergenInfoOf(row: ItemRow): AllergenInfo {
  // "missing" wins over "incomplete": no data at all is the more honest label,
  // and an active allergen filter hides both (FR-15, FR-33).
  if (!row.has_allergen_data) return 'missing';
  return row.unknown_codes.length > 0 ? 'incomplete' : 'complete';
}

function toMenuItem(row: ItemRow): MenuItem {
  return {
    id: Number(row.id),
    name: row.name,
    nameEn: row.name_en,
    description: row.description,
    category: row.category,
    position: row.position,
    priceUnit: row.price_unit,
    allergenInfo: allergenInfoOf(row),
    allergens: row.allergens,
    additives: row.additives,
    unknownCodes: row.unknown_codes,
    dietaryTags: row.dietary_tags,
    prices: row.prices,
  };
}

function isStale(importedAt: Date, now: Date): boolean {
  return now.getTime() - importedAt.getTime() > STALE_AFTER_HOURS * 3_600_000;
}

async function nextOpenDateAfter(
  db: Queryable,
  locationId: string,
  date: string,
): Promise<string | null> {
  const found = await db.query<{ served_on: string }>(
    // ::text, like every other read of served_on: without it pg returns a
    // Date at Berlin midnight, which serialises as 23:00 the day before.
    `SELECT served_on::text AS served_on FROM menus
     WHERE mensa_location_id = $1 AND served_on > $2
     ORDER BY served_on LIMIT 1`,
    [locationId, date],
  );
  return found.rows[0]?.served_on ?? null;
}

async function loadItemsByMenu(db: Queryable, menuIds: string[]): Promise<Map<string, MenuItem[]>> {
  const byMenu = new Map<string, MenuItem[]>();
  if (menuIds.length === 0) return byMenu;

  const items = await db.query<ItemRow>(ITEMS_SQL, [menuIds]);
  for (const row of items.rows) {
    const list = byMenu.get(row.menu_id) ?? [];
    list.push(toMenuItem(row));
    byMenu.set(row.menu_id, list);
  }
  return byMenu;
}

function openDay(location: Location, menu: MenuRow, items: MenuItem[], now: Date): MenuDay {
  return {
    date: menu.served_on,
    status: 'open',
    location: { slug: location.slug, name: location.name },
    importedAt: menu.imported_at.toISOString(),
    isStale: isStale(menu.imported_at, now),
    items,
  };
}

function closedDay(location: Location, date: string, nextOpenDate: string | null): MenuDay {
  return {
    date,
    status: 'closed',
    location: { slug: location.slug, name: location.name },
    nextOpenDate,
    items: [],
  };
}

export async function getMenuDay(
  db: Queryable,
  location: Location,
  date: string,
  now: Date,
): Promise<MenuDay> {
  const found = await db.query<MenuRow>(
    `SELECT id, served_on::text AS served_on, imported_at FROM menus
     WHERE mensa_location_id = $1 AND served_on = $2`,
    [location.id, date],
  );

  const menu = found.rows[0];
  if (!menu) {
    return closedDay(location, date, await nextOpenDateAfter(db, location.id, date));
  }

  const items = await loadItemsByMenu(db, [menu.id]);
  return openDay(location, menu, items.get(menu.id) ?? [], now);
}

export async function getMenuRange(
  db: Queryable,
  location: Location,
  from: string,
  to: string,
  now: Date,
): Promise<MenuDay[]> {
  const found = await db.query<MenuRow>(
    `SELECT id, served_on::text AS served_on, imported_at FROM menus
     WHERE mensa_location_id = $1 AND served_on BETWEEN $2 AND $3
     ORDER BY served_on`,
    [location.id, from, to],
  );

  const openByDate = new Map(found.rows.map((row) => [row.served_on, row]));
  const items = await loadItemsByMenu(
    db,
    found.rows.map((row) => row.id),
  );
  // One query covers every closed day in the range: the next open day is
  // either later in the range or the first one after it.
  const afterRange = await nextOpenDateAfter(db, location.id, to);

  const days: MenuDay[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const menu = openByDate.get(date);
    if (menu) {
      days.push(openDay(location, menu, items.get(menu.id) ?? [], now));
      continue;
    }
    const laterInRange = found.rows.find((row) => row.served_on > date)?.served_on;
    days.push(closedDay(location, date, laterInRange ?? afterRange));
  }

  return days;
}
