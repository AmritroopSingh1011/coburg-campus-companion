import type { Allergen, MenuItem } from '../types/menu.ts';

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
 * The parent of a code, from the legend the API sent. The fallback is only
 * reached for a code the legend does not list (FR-33) or when the allergen
 * list could not be loaded: `h4` belongs to `h`, `a1` to `a`. Guessing is a
 * poor second to the real hierarchy, but losing the protection is worse.
 */
function parentOf(code: string, hierarchy: ReadonlyMap<string, string | null>): string | null {
  const known = hierarchy.get(code);
  if (known !== undefined) return known;

  const stripped = code.replace(/\d+$/, '');
  return stripped === code || stripped === '' ? null : stripped;
}

export function hierarchyOf(allergens: Allergen[]): ReadonlyMap<string, string | null> {
  return new Map(allergens.map((entry) => [entry.code, entry.parentCode]));
}

/**
 * The codes that hide a dish, in two sets, because they match differently.
 *
 * `chosen` matches a dish allergen by its own code or by its parent: excluding
 * `a` hides a dish tagged only `a1`.
 *
 * `ancestors` matches only a dish allergen's own code: excluding `h4` hides a
 * dish tagged bare `h`, because an unspecified nut may be the cashew. It must
 * not match by parent, or excluding `h4` would also hide `h1`, and siblings
 * are not each other's problem (FR-32).
 */
export function exclusionSets(
  excluded: string[],
  hierarchy: ReadonlyMap<string, string | null>,
): { chosen: ReadonlySet<string>; ancestors: ReadonlySet<string> } {
  const chosen = new Set(excluded);
  const ancestors = new Set<string>();

  for (const code of excluded) {
    const parent = parentOf(code, hierarchy);
    if (parent !== null) ancestors.add(parent);
  }

  return { chosen, ancestors };
}

/**
 * FR-32: exclusion runs from parent to child, never between siblings, and now
 * also from child to the bare parent. Excluding `a` hides a dish tagged only
 * `a1`; excluding `a1` hides a dish tagged bare `a`, whose gluten may be
 * wheat; excluding `a1` still leaves a dish tagged `a2` alone.
 */
export function carriesExcludedAllergen(
  item: MenuItem,
  sets: { chosen: ReadonlySet<string>; ancestors: ReadonlySet<string> },
): boolean {
  return item.allergens.some(
    (allergen) =>
      sets.chosen.has(allergen.code) ||
      (allergen.parentCode !== null && sets.chosen.has(allergen.parentCode)) ||
      sets.ancestors.has(allergen.code),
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

export function applyFilters(
  items: MenuItem[],
  filters: Filters,
  allergens: Allergen[],
): MenuItem[] {
  const sets = exclusionSets(filters.excluded, hierarchyOf(allergens));
  const hasExclusions = filters.excluded.length > 0;

  return items.filter(
    (item) =>
      matchesDiet(item, filters.diet) &&
      !isHiddenByUnknownData(item, hasExclusions) &&
      !carriesExcludedAllergen(item, sets),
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
