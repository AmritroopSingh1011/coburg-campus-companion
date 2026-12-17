import type { MenuItem } from '../types/menu.ts';

export type DishGroup = { category: string; items: MenuItem[] };

/**
 * Groups dishes under their category heading, keeping the order the API sent
 * (position within a day), so the first category on screen is the first one
 * the Mensa lists.
 */
export function groupByCategory(items: MenuItem[]): DishGroup[] {
  const groups = new Map<string, MenuItem[]>();

  for (const item of items) {
    const existing = groups.get(item.category);
    if (existing) {
      existing.push(item);
      continue;
    }
    groups.set(item.category, [item]);
  }

  return [...groups].map(([category, grouped]) => ({ category, items: grouped }));
}
