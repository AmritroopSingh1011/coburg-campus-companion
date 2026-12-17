import { useCallback, useEffect, useState } from 'react';

export type Route = {
  /** ISO date, or null for "today". */
  date: string | null;
  /** Menu item id, when the dish detail is open. */
  dish: number | null;
  filters: boolean;
};

function readRoute(): Route {
  const query = new URLSearchParams(globalThis.location.search);
  const dish = Number(query.get('dish'));

  return {
    date: query.get('date'),
    dish: Number.isSafeInteger(dish) && dish > 0 ? dish : null,
    filters: query.get('view') === 'filters',
  };
}

function toSearch(route: Route): string {
  const query = new URLSearchParams();
  if (route.date) query.set('date', route.date);
  if (route.dish !== null) query.set('dish', String(route.dish));
  if (route.filters) query.set('view', 'filters');

  const search = query.toString();
  return search ? `?${search}` : globalThis.location.pathname;
}

/**
 * Screen state in the query string rather than the path, so a reload works on
 * any static host without rewrite rules. The browser Back button moves between
 * screens because each change is a history entry.
 */
export function useRoute(): [Route, (changes: Partial<Route>) => void] {
  const [route, setRoute] = useState<Route>(readRoute);

  useEffect(() => {
    const onPopState = () => {
      setRoute(readRoute());
    };
    globalThis.addEventListener('popstate', onPopState);
    return () => {
      globalThis.removeEventListener('popstate', onPopState);
    };
  }, []);

  const navigate = useCallback((changes: Partial<Route>) => {
    setRoute((current) => {
      const next = { ...current, ...changes };
      globalThis.history.pushState(null, '', toSearch(next));
      return next;
    });
  }, []);

  return [route, navigate];
}
