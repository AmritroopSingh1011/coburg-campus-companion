import { useTranslation } from '../i18n/LanguageContext.tsx';
import { isFiltering, type Diet, type Filters } from '../lib/filters.ts';
import styles from './FilterChips.module.css';

type FilterChipsProps = {
  filters: Filters;
  onChange: (filters: Filters) => void;
  onOpenFilters: () => void;
};

/** FR-12: the active filters are visible on the menu and clearable in one tap. */
export function FilterChips({ filters, onChange, onOpenFilters }: FilterChipsProps) {
  const { t } = useTranslation();
  const excludedCount = filters.excluded.length;

  const toggleDiet = (diet: Diet) => {
    onChange({ ...filters, diet: filters.diet === diet ? 'all' : diet });
  };

  return (
    <div className={styles.row}>
      {(['vegan', 'vegetarian'] as const).map((diet) => (
        <button
          key={diet}
          type="button"
          className={styles.chip}
          aria-pressed={filters.diet === diet}
          onClick={() => {
            toggleDiet(diet);
          }}
        >
          {t(diet)}
        </button>
      ))}

      <button type="button" className={styles.exclude} onClick={onOpenFilters}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M1 3h14v1.6H1V3Zm2.4 4.2h9.2v1.6H3.4V7.2ZM6 11.4h4V13H6v-1.6Z" />
        </svg>
        {excludedCount > 0
          ? t('excludeAllergensCount', { count: excludedCount })
          : t('excludeAllergens')}
      </button>

      {isFiltering(filters) && (
        <button
          type="button"
          className={styles.clear}
          onClick={() => {
            onChange({ diet: 'all', excluded: [] });
          }}
        >
          {t('clearFilters')}
        </button>
      )}
    </div>
  );
}
