/** Device storage keys (FR-13, NFR-15). Nothing here is personal data. */
export const STORAGE_KEYS = {
  language: 'ccc.language',
  tier: 'ccc.tier',
  diet: 'ccc.diet',
  excludedAllergens: 'ccc.excludedAllergens',
} as const;

/** The subset of localStorage this app uses, so tests need no DOM. */
export type DeviceStorage = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * Reads a stored value and hands it to `accept`, which returns the value or
 * null if it is not usable. Anything unreadable falls back, because local
 * storage can hold whatever a previous version, or a person with developer
 * tools open, left behind.
 */
export function readStored<T>(
  storage: DeviceStorage | null,
  key: string,
  accept: (value: unknown) => T | null,
  fallback: T,
): T {
  if (!storage) return fallback;

  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    // Safari throws on reads in private mode rather than returning null.
    return fallback;
  }
  if (raw === null) return fallback;

  try {
    return accept(JSON.parse(raw)) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeStored(storage: DeviceStorage | null, key: string, value: unknown): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // A full or disabled store must not break the page: the choice simply
    // does not survive this visit.
  }
}

/** localStorage, or null where it is unavailable (private mode, SSR). */
export function deviceStorage(): DeviceStorage | null {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}
