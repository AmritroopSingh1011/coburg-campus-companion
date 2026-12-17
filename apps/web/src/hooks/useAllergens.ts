import { useEffect, useState } from 'react';
import { getAllergens } from '../api/menus.ts';
import type { Allergen } from '../types/menu.ts';

/**
 * The exclusion list (FR-11). Letter codes only: the endpoint that feeds this
 * is /api/allergens, never /api/additives (FR-34).
 */
export function useAllergens(): Allergen[] {
  const [allergens, setAllergens] = useState<Allergen[]>([]);

  useEffect(() => {
    const controller = new AbortController();

    getAllergens(controller.signal)
      .then(setAllergens)
      .catch(() => {
        // The filter screen still works with an empty list: the user sees no
        // options rather than a broken page, and the menu stays unfiltered.
        setAllergens([]);
      });

    return () => {
      controller.abort();
    };
  }, []);

  return allergens;
}
