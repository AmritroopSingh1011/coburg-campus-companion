import type { Allergen, Coded, MenuDay, MenuItem, Price, PriceUnit } from '../types/menu.ts';
import { getJson } from './client.ts';

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) throw new TypeError('expected an object');
  return value as Record<string, unknown>;
}

function asString(value: unknown, field: string): string {
  if (typeof value !== 'string') throw new TypeError(`${field} is not a string`);
  return value;
}

function asArray(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) throw new TypeError(`${field} is not an array`);
  return value;
}

function asStringOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function toAllergen(value: unknown): Allergen {
  const row = asRecord(value);
  return {
    code: asString(row.code, 'allergen.code'),
    parentCode: asStringOrNull(row.parentCode),
    nameDe: asString(row.nameDe, 'allergen.nameDe'),
    nameEn: asStringOrNull(row.nameEn),
  };
}

function toCoded(value: unknown): Coded {
  const row = asRecord(value);
  return {
    code: asString(row.code, 'code'),
    nameDe: asString(row.nameDe, 'nameDe'),
    nameEn: asStringOrNull(row.nameEn),
  };
}

function toPrice(value: unknown): Price {
  const row = asRecord(value);
  if (typeof row.amountCents !== 'number') throw new TypeError('price.amountCents is not a number');
  return { tier: asString(row.tier, 'price.tier'), amountCents: row.amountCents };
}

function toItem(value: unknown): MenuItem {
  const row = asRecord(value);
  const info = row.allergenInfo;

  // Anything other than the three documented values is treated as "missing".
  // Guessing "complete" here would show a dish as safe on data we cannot read,
  // which is the failure FR-15 exists to prevent.
  const allergenInfo =
    info === 'complete' || info === 'incomplete' || info === 'missing' ? info : 'missing';

  return {
    id: typeof row.id === 'number' ? row.id : Number(row.id),
    name: asString(row.name, 'item.name'),
    nameEn: asStringOrNull(row.nameEn),
    category: asString(row.category, 'item.category'),
    position: typeof row.position === 'number' ? row.position : 0,
    priceUnit: row.priceUnit === 'per_100g' ? 'per_100g' : ('portion' satisfies PriceUnit),
    allergenInfo,
    allergens: asArray(row.allergens, 'item.allergens').map(toAllergen),
    additives: asArray(row.additives, 'item.additives').map(toCoded),
    unknownCodes: asArray(row.unknownCodes, 'item.unknownCodes').map((code) =>
      asString(code, 'unknownCode'),
    ),
    dietaryTags: asArray(row.dietaryTags, 'item.dietaryTags').map(toCoded),
    prices: asArray(row.prices, 'item.prices').map(toPrice),
  };
}

function toDay(value: unknown): MenuDay {
  const row = asRecord(value);
  const location = asRecord(row.location);

  return {
    date: asString(row.date, 'day.date'),
    status: row.status === 'closed' ? 'closed' : 'open',
    location: {
      slug: asString(location.slug, 'location.slug'),
      name: asString(location.name, 'location.name'),
    },
    ...(typeof row.importedAt === 'string' ? { importedAt: row.importedAt } : {}),
    ...(typeof row.isStale === 'boolean' ? { isStale: row.isStale } : {}),
    nextOpenDate: asStringOrNull(row.nextOpenDate),
    items: asArray(row.items, 'day.items').map(toItem),
  };
}

/** One request covers the whole week, so switching day needs no network (NFR-3). */
export async function getMenuRange(
  from: string,
  to: string,
  signal?: AbortSignal,
): Promise<MenuDay[]> {
  const query = new URLSearchParams({ from, to });
  const body = asRecord(await getJson(`/api/menus?${query.toString()}`, signal));
  return asArray(body.days, 'days').map(toDay);
}

export async function getAllergens(signal?: AbortSignal): Promise<Allergen[]> {
  const body = asRecord(await getJson('/api/allergens', signal));
  return asArray(body.allergens, 'allergens').map(toAllergen);
}
