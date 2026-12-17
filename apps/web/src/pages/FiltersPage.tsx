import { useTranslation } from '../i18n/LanguageContext.tsx';
import { DIETS, type Diet, type Filters } from '../lib/filters.ts';
import type { Allergen } from '../types/menu.ts';
import styles from './FiltersPage.module.css';

type FiltersPageProps = {
  allergens: Allergen[];
  filters: Filters;
  matchCount: number;
  onChange: (filters: Filters) => void;
  onClose: () => void;
};

const DIET_LABELS: Record<Diet, 'showAll' | 'vegetarianInclVegan' | 'vegan'> = {
  all: 'showAll',
  vegetarian: 'vegetarianInclVegan',
  vegan: 'vegan',
};

export function FiltersPage({
  allergens,
  filters,
  matchCount,
  onChange,
  onClose,
}: FiltersPageProps) {
  const { t, allergen: label } = useTranslation();

  const topLevel = allergens.filter((entry) => entry.parentCode === null);
  const childrenOf = (code: string) => allergens.filter((entry) => entry.parentCode === code);
  const excluded = new Set(filters.excluded);

  const toggle = (code: string) => {
    const next = new Set(excluded);
    if (next.has(code)) {
      next.delete(code);
    } else {
      next.add(code);
    }
    onChange({ ...filters, excluded: [...next] });
  };

  return (
    <>
      <div className={styles.head}>
        <button type="button" className={styles.back} onClick={onClose}>
          <span aria-hidden="true">‹</span> {t('back')}
        </button>
        <h2 className={styles.title}>{t('filters')}</h2>
      </div>

      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('diet')}</legend>
        {DIETS.map((diet) => (
          <label key={diet} className={styles.option}>
            <input
              type="radio"
              name="diet"
              value={diet}
              checked={filters.diet === diet}
              onChange={() => {
                onChange({ ...filters, diet });
              }}
            />
            {t(DIET_LABELS[diet])}
          </label>
        ))}
      </fieldset>

      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('excludeAllergens')}</legend>
        <p className={styles.intro}>{t('excludeAllergensIntro')}</p>

        {topLevel.map((entry) => {
          const children = childrenOf(entry.code);
          const parentExcluded = excluded.has(entry.code);

          return (
            <div key={entry.code} className={styles.allergen}>
              <label className={styles.option}>
                <input
                  type="checkbox"
                  checked={parentExcluded}
                  onChange={() => {
                    toggle(entry.code);
                  }}
                />
                <span className={styles.name}>{label(entry.code, entry.nameDe)}</span>
                <span className={styles.code}>{entry.code}</span>
              </label>

              {/* FR-32: checking the parent covers every sub-code, and showing
                  them ticked is how the user sees that it did. */}
              {parentExcluded && children.length > 0 && (
                <div className={styles.children}>
                  <p className={styles.childNote}>{t('includesSubCodes')}</p>
                  {children.map((child) => (
                    <label key={child.code} className={styles.childOption}>
                      <input type="checkbox" checked disabled />
                      <span className={styles.name}>{label(child.code, child.nameDe)}</span>
                      <span className={styles.code}>{child.code}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        <p className={styles.intro}>{t('additivesNotFilters')}</p>
      </fieldset>

      <div className={styles.bar}>
        <button
          type="button"
          className={styles.clearAll}
          onClick={() => {
            onChange({ diet: 'all', excluded: [] });
          }}
        >
          {t('clearAll')}
        </button>
        <button type="button" className={styles.apply} onClick={onClose}>
          {matchCount === 1 ? t('showDish') : t('showDishes', { count: matchCount })}
        </button>
      </div>
    </>
  );
}
