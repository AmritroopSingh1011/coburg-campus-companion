import de from './de.json' with { type: 'json' };
import en from './en.json' with { type: 'json' };

export const LANGUAGES = ['de', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

/** German is the default (NFR-24). */
export const DEFAULT_LANGUAGE: Language = 'de';

export type MessageKey = keyof typeof de;

const CATALOGUES: Record<Language, Record<string, string>> = { de, en };

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.includes(value as Language);
}

/**
 * Looks up a message and fills `{name}` placeholders. A missing key returns
 * the key itself rather than an empty string, so a gap is visible on screen
 * instead of silently blanking a label.
 */
export function translate(
  language: Language,
  key: MessageKey,
  values: Record<string, string | number> = {},
): string {
  const text = CATALOGUES[language][key] ?? key;
  return text.replace(/\{(\w+)\}/g, (placeholder, name: string) => {
    const value = values[name];
    return value === undefined ? placeholder : String(value);
  });
}

/**
 * The short allergen label for a code, e.g. "Gluten" for `a`. The database
 * holds the full legal wording, which is right on the dish detail but too long
 * for a card or a checkbox. An unseeded code has no label and falls back to
 * the name the API sent.
 */
export function allergenLabel(language: Language, code: string, fallback: string): string {
  return CATALOGUES[language][`allergen.${code}`] ?? fallback;
}

/** The display label for a source category key, e.g. `main`. */
export function categoryLabel(language: Language, category: string): string {
  return CATALOGUES[language][`category.${category}`] ?? category;
}
