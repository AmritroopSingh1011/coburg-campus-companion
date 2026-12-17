import { useCallback, useState } from 'react';
import { deviceStorage, readStored, writeStored } from '../lib/storage.ts';

/**
 * State that survives a reload (FR-13). `accept` validates what was stored;
 * returning null for anything unexpected keeps a hand-edited value from
 * reaching the UI.
 */
export function useStoredState<T>(
  key: string,
  accept: (value: unknown) => T | null,
  fallback: T,
): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => readStored(deviceStorage(), key, accept, fallback));

  const store = useCallback(
    (next: T) => {
      setValue(next);
      writeStored(deviceStorage(), key, next);
    },
    [key],
  );

  return [value, store];
}
