/** The shapes `docs/API_SPECIFICATION.md` documents for the menu endpoints. */

export const TIERS = ['student', 'staff', 'guests', 'special_price'] as const;
export type Tier = (typeof TIERS)[number];

export type PriceUnit = 'portion' | 'per_100g';

/**
 * `missing` means no codes at all, `incomplete` means at least one code was
 * not recognised. Both are hidden by an active allergen filter (FR-15, FR-33);
 * neither ever means "free of allergens".
 */
export type AllergenInfo = 'complete' | 'incomplete' | 'missing';

export type Allergen = {
  code: string;
  /** The parent code, so a client can filter `a` and catch `a1` (FR-32). */
  parentCode: string | null;
  nameDe: string;
  nameEn: string | null;
};

export type Coded = {
  code: string;
  nameDe: string;
  nameEn: string | null;
};

export type Price = {
  tier: string;
  amountCents: number;
};

export type MenuItem = {
  id: number;
  name: string;
  nameEn: string | null;
  category: string;
  position: number;
  priceUnit: PriceUnit;
  allergenInfo: AllergenInfo;
  allergens: Allergen[];
  additives: Coded[];
  unknownCodes: string[];
  dietaryTags: Coded[];
  prices: Price[];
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
