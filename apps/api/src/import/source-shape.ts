// Validates the upstream response against the shape recorded in
// API_SPECIFICATION.md before anything is written, and converts it into our own
// vocabulary. A renamed or retyped field fails the run here rather than writing
// nulls into the menu (SEC-20, THR-1).
//
// Extra fields are allowed: the real response also carries CO2 and nutrition
// data that DATABASE_DESIGN.md deliberately does not model yet.

export type SourceMeal = {
  servedOn: string;
  name: string;
  nameEn: string | null;
  recipeId: number | null;
  /** Euros, as sent. The import converts to integer cents. */
  priceEuros: { student: number; staff: number; guests: number; specialPrice: number };
  rawAllergenCodes: string;
  rawDietaryIcons: string;
};

const GERMAN_DATE = /^(?<day>\d{2})\.(?<month>\d{2})\.(?<year>\d{4})$/;

function asObject(value: unknown, where: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${where} is not an object`);
  }
  return value as Record<string, unknown>;
}

function requireString(source: Record<string, unknown>, field: string, where: string): string {
  const value = source[field];
  if (typeof value !== 'string') {
    throw new Error(`${where}: field "${field}" is missing or not a string`);
  }
  return value;
}

function requireNumber(source: Record<string, unknown>, field: string, where: string): number {
  const value = source[field];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${where}: field "${field}" is missing or not a number`);
  }
  return value;
}

function optionalString(source: Record<string, unknown>, field: string): string | null {
  const value = source[field];
  return typeof value === 'string' && value !== '' ? value : null;
}

/** Converts the source's `DD.MM.YYYY` to an ISO date, rejecting impossible days. */
export function parseGermanDate(raw: string): string {
  const groups = GERMAN_DATE.exec(raw)?.groups;
  if (!groups?.day || !groups.month || !groups.year) {
    throw new Error(`date "${raw}" is not in DD.MM.YYYY form`);
  }

  const iso = `${groups.year}-${groups.month}-${groups.day}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || !parsed.toISOString().startsWith(iso)) {
    throw new Error(`date "${raw}" is not a real date`);
  }
  return iso;
}

export function parseMealsResponse(payload: unknown): SourceMeal[] {
  if (!Array.isArray(payload)) {
    throw new Error('meals response is not an array');
  }

  return payload.map((entry, index) => {
    const where = `meals[${index}]`;
    const meal = asObject(entry, where);

    return {
      servedOn: parseGermanDate(requireString(meal, 'prod', where)),
      name: requireString(meal, 'title', where),
      nameEn: optionalString(meal, 'title_eng'),
      recipeId: typeof meal['rezeptur_id'] === 'number' ? meal['rezeptur_id'] : null,
      priceEuros: {
        student: requireNumber(meal, 'student', where),
        staff: requireNumber(meal, 'bedienstete', where),
        guests: requireNumber(meal, 'gaeste', where),
        specialPrice: requireNumber(meal, 'sonder', where),
      },
      rawAllergenCodes: requireString(meal, 'allergens', where),
      rawDietaryIcons: requireString(meal, 'essenssymbole', where),
    };
  });
}

/** Dish count per category, so the import asks for meals only where there are any. */
export function parseCategoryCountsResponse(payload: unknown): Map<string, number> {
  if (!Array.isArray(payload)) {
    throw new Error('category counts response is not an array');
  }

  const counts = new Map<string, number>();
  payload.forEach((entry, index) => {
    const where = `categories[${index}]`;
    const row = asObject(entry, where);
    const categories = row['categories'];
    if (!Array.isArray(categories) || typeof categories[0] !== 'string') {
      throw new Error(`${where}: field "categories" is missing or not a list of strings`);
    }
    counts.set(categories[0], requireNumber(row, 'meals_count', where));
  });

  return counts;
}
