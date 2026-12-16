import { useTranslation } from '../i18n/LanguageContext.tsx';
import { formatPrice } from '../lib/format.ts';
import { dishName, priceOf } from '../lib/dish.ts';
import type { MenuItem, Tier } from '../types/menu.ts';
import { AllergenWarning } from './AllergenWarning.tsx';
import styles from './DishCard.module.css';

type DishCardProps = {
  item: MenuItem;
  tier: Tier;
  onOpen: (id: number) => void;
};

export function DishCard({ item, tier, onOpen }: DishCardProps) {
  const { t, language, allergen } = useTranslation();
  const price = priceOf(item, tier);
  // Vegan implies vegetarian, so only the stronger tag is shown (UI_DESIGN 4.1).
  const tag = item.dietaryTags.some((entry) => entry.code === 'vegan')
    ? 'vegan'
    : item.dietaryTags.some((entry) => entry.code === 'vegetarian')
      ? 'vegetarian'
      : null;

  return (
    <li>
      <button
        type="button"
        className={styles.card}
        onClick={() => {
          onOpen(item.id);
        }}
      >
        <span className={styles.head}>
          <h3 className={styles.name}>{dishName(item, language)}</h3>
          <span className={styles.priceBlock}>
            <span className={styles.price}>{price === null ? '—' : formatPrice(price)}</span>
            {item.priceUnit === 'per_100g' && (
              <span className={styles.unit}>{t('perHundredGrams')}</span>
            )}
          </span>
        </span>

        {tag && <span className={styles.tag}>{t(tag)}</span>}

        {item.allergenInfo === 'missing' ? (
          <AllergenWarning />
        ) : (
          item.allergens.length > 0 && (
            <p className={styles.contains}>
              {t('contains')}{' '}
              {item.allergens
                .map((entry) => `${allergen(entry.code, entry.nameDe)} (${entry.code})`)
                .join(' · ')}
            </p>
          )
        )}

        {item.additives.length > 0 && (
          <p className={styles.additives}>
            {t('additives')} {item.additives.map((entry) => entry.code).join(', ')}
          </p>
        )}
      </button>
    </li>
  );
}
