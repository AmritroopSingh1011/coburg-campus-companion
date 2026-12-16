import { useCallback, useEffect, useState } from 'react';
import { getMenuRange } from '../api/menus.ts';
import { addDays, berlinToday } from '../lib/format.ts';
import type { MenuDay } from '../types/menu.ts';

/** Today plus six, the window the import fills (FR-3). */
const DAYS_AHEAD = 7;

export type MenuState =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'ready'; days: MenuDay[] };

/**
 * The dates the week request covers. The API answers with one entry per date
 * in the range, closed days included, so the day strip can be drawn from this
 * list at the first paint instead of waiting for the response (NFR-30).
 */
export function menuWindow(from: string): string[] {
  return Array.from({ length: DAYS_AHEAD }, (_, offset) => addDays(from, offset));
}

/**
 * Loads the whole week in one request. Every later day change reads from this
 * list, so filtering and day switching never touch the network (NFR-3).
 */
export function useMenus(): MenuState {
  const [state, setState] = useState<MenuState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    setAttempt((count) => count + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });

    const from = berlinToday();
    getMenuRange(from, addDays(from, DAYS_AHEAD - 1), controller.signal)
      .then((days) => {
        setState({ status: 'ready', days });
      })
      .catch((error: unknown) => {
        // An abort is this effect being cleaned up, not a failure to show.
        if (controller.signal.aborted) return;
        console.error(error);
        setState({ status: 'error', retry });
      });

    return () => {
      controller.abort();
    };
  }, [attempt, retry]);

  return state;
}
