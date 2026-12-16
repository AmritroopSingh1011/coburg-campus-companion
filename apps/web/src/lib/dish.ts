import type { Language } from '../i18n/messages.ts';
import type { Coded, MenuItem, Tier } from '../types/menu.ts';

/**
 * The English title comes from the source, not from us. When it sent none,
 * the German name is shown rather than an empty line (UI_DESIGN section 5).
 */
export function dishName(item: MenuItem, language: Language): string {
  if (language === 'en' && item.nameEn) return item.nameEn;
  return item.name;
}

/** The legend name in the reader's language, falling back to German. */
export function codedName(entry: Coded, language: Language): string {
  if (language === 'en' && entry.nameEn) return entry.nameEn;
  return entry.nameDe;
}

/** All four tier prices are stored; none is derived from another (FR-4). */
export function priceOf(item: MenuItem, tier: Tier): number | null {
  return item.prices.find((price) => price.tier === tier)?.amountCents ?? null;
}
