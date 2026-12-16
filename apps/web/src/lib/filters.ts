import type { MenuItem } from '../types/menu.ts';

export const DIETS = ['all', 'vegetarian', 'vegan'] as const;
export type Diet = (typeof DIETS)[number];

export type Filters = {
  diet: Diet;
  /** Allergen codes the user excluded. Never additive codes (FR-34). */
  excluded: string[];
};

export const NO_FILTERS: Filters = { diet: 'all', excluded: [] };

export function isDiet(value: unknown): value is Diet {
  return DIETS.includes(value as Diet);
}

function hasTag(item: MenuItem, code: string): boolean {
  return item.dietaryTags.some((tag) => tag.code === code);
}

/** Vegan is a stricter vegetarian, so a vegan dish passes the vegetarian filter. */
export function matchesDiet(item: MenuItem, diet: Diet): boolean {
  if (diet === 'all') return true;
  if (diet === 'vegan') return hasTag(item, 'vegan');
  return hasTag(item, 'vegetarian') || hasTag(item, 'vegan');
}

/**
 * FR-32: exclusion runs from parent to child, never between siblings.
 * Excluding `a` hides a dish tagged only `a1`, because the API sends
 * `parentCode` on every allergen. Excluding `a1` leaves a dish tagged `a2`
 * alone: they are siblings, not ancestor and descendant.
 */
export function carriesExcludedAllergen(item: MenuItem, excluded: ReadonlySet<string>): boolean {
  return item.allergens.some(
    (allergen) =>
      excluded.has(allergen.code) ||
      (allergen.parentCode !== null && excluded.has(allergen.parentCode)),
  );
}

/**
 * FR-15 and FR-33: a dish whose allergen data is missing or incomplete is
 * unknown, never safe. As soon as the user excludes anything, it is hidden.
 * With no exclusion set it stays listed, carrying its warning.
 */
export function isHiddenByUnknownData(item: MenuItem, hasExclusions: boolean): boolean {
  return hasExclusions && item.allergenInfo !== 'complete';
}

export function applyFilters(items: MenuItem[], filters: Filters): MenuItem[] {
  const excluded = new Set(filters.excluded);
  const hasExclusions = excluded.size > 0;

  return items.filter(
    (item) =>
      matchesDiet(item, filters.diet) &&
      !isHiddenByUnknownData(item, hasExclusions) &&
      !carriesExcludedAllergen(item, excluded),
  );
}

export function isFiltering(filters: Filters): boolean {
  return filters.diet !== 'all' || filters.excluded.length > 0;
}

/** Accepts stored filters, rejecting anything a hand-edited value could hold. */
export function acceptFilters(value: unknown): Filters | null {
  if (typeof value !== 'object' || value === null) return null;
  const candidate = value as { diet?: unknown; excluded?: unknown };

  if (!isDiet(candidate.diet)) return null;
  if (!Array.isArray(candidate.excluded)) return null;
  if (!candidate.excluded.every((code) => typeof code === 'string')) return null;

  return { diet: candidate.diet, excluded: candidate.excluded };
}
