// The source sends allergens, additives and dietary icons as comma-separated
// code strings. Splitting them is the safety-critical part of the import: a
// code silently dropped here would present a dish as free of an allergen
// nobody has checked (FR-33, SEC-21).

export type KnownCodes = {
  allergens: ReadonlySet<string>;
  additives: ReadonlySet<string>;
};

export type ClassifiedCodes = {
  allergenCodes: string[];
  additiveCodes: string[];
  unknownCodes: string[];
};

// v1 needs only these two (FR-10). Every other icon id is ignored for
// filtering and logged, as API_SPECIFICATION.md records.
const DIETARY_TAG_BY_ICON_ID = new Map([
  ['53', 'vegetarian'],
  ['54', 'vegan'],
]);

function splitCodes(raw: string): string[] {
  const seen = new Set<string>();
  for (const part of raw.split(',')) {
    const code = part.trim();
    if (code !== '') seen.add(code);
  }
  return [...seen];
}

/**
 * Sorts one dish's code string into the three vocabularies. Codes are kept
 * exactly as sent, including case: a code differing only in case from a seeded
 * one counts as unknown rather than being assumed to mean the same allergen.
 */
export function classifySourceCodes(raw: string, known: KnownCodes): ClassifiedCodes {
  const classified: ClassifiedCodes = { allergenCodes: [], additiveCodes: [], unknownCodes: [] };

  for (const code of splitCodes(raw)) {
    if (known.allergens.has(code)) {
      classified.allergenCodes.push(code);
    } else if (known.additives.has(code)) {
      classified.additiveCodes.push(code);
    } else {
      classified.unknownCodes.push(code);
    }
  }

  return classified;
}

/**
 * False when no allergen code was recognised, which covers both a dish with no
 * codes at all and a dish carrying only additives. Absence of data is never
 * "safe" (FR-15, open decision 6).
 */
export function hasAllergenData(classified: ClassifiedCodes): boolean {
  return classified.allergenCodes.length > 0;
}

/** Maps `essenssymbole` ids to dietary tag codes, reporting ids v1 ignores. */
export function parseDietaryIcons(raw: string): {
  tagCodes: string[];
  ignoredIconIds: string[];
} {
  const tagCodes: string[] = [];
  const ignoredIconIds: string[] = [];

  for (const iconId of splitCodes(raw)) {
    const tagCode = DIETARY_TAG_BY_ICON_ID.get(iconId);
    if (tagCode === undefined) {
      ignoredIconIds.push(iconId);
    } else {
      tagCodes.push(tagCode);
    }
  }

  return { tagCodes, ignoredIconIds };
}
