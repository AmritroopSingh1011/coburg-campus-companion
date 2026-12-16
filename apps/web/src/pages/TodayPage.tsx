import { useTranslation } from '../i18n/LanguageContext.tsx';
import { DayStrip } from '../components/DayStrip.tsx';
import { FilterChips } from '../components/FilterChips.tsx';
import { DishCard } from '../components/DishCard.tsx';
import { Skeleton } from '../components/Skeleton.tsx';
import { StaleNotice } from '../components/StaleNotice.tsx';
import { StateCard } from '../components/StateCard.tsx';
import { TierSelect } from '../components/TierSelect.tsx';
import { formatFullDate, formatWeekdayAndDate } from '../lib/format.ts';
import { freshnessOf } from '../lib/freshness.ts';
import { groupByCategory } from '../lib/dish-groups.ts';
import { applyFilters, isFiltering, type Filters } from '../lib/filters.ts';
import type { MenuState } from '../hooks/useMenus.ts';
import type { Allergen, Tier } from '../types/menu.ts';
import styles from './TodayPage.module.css';

type TodayPageProps = {
  menus: MenuState;
  today: string;
  selectedDate: string;
  tier: Tier;
  filters: Filters;
  allergens: Allergen[];
  onSelectDate: (date: string) => void;
  onSelectTier: (tier: Tier) => void;
  onChangeFilters: (filters: Filters) => void;
  onOpenFilters: () => void;
  onOpenDish: (id: number) => void;
};

export function TodayPage({
  menus,
  today,
  selectedDate,
  tier,
  filters,
  allergens,
  onSelectDate,
  onSelectTier,
  onChangeFilters,
  onOpenFilters,
  onOpenDish,
}: TodayPageProps) {
  const { t, language, category } = useTranslation();

  if (menus.status === 'loading') return <Skeleton />;

  if (menus.status === 'error') {
    return (
      <StateCard
        title={t('errorTitle')}
        text={t('errorText')}
        action={{ label: t('retry'), onClick: menus.retry }}
      />
    );
  }

  const day = menus.days.find((entry) => entry.date === selectedDate) ?? menus.days[0];
  if (!day) {
    return <StateCard title={t('closedTitle')} text={t('closedText')} />;
  }

  const freshness = day.importedAt ? freshnessOf(day.importedAt, today) : null;
  const visible = applyFilters(day.items, filters, allergens);
  // When the data is stale the notice below states the age, so the date line
  // does not repeat it.
  const stale = day.isStale === true && freshness !== null;

  return (
    <>
      <div className={styles.dateLine}>
        <div>
          <p className={styles.date}>{formatFullDate(day.date, language)}</p>
          {freshness && !stale && (
            <p className={styles.updated}>{t(freshness.key, freshness.values)}</p>
          )}
        </div>
        {/* FR-6: one active location, so the button names it but does nothing
            until a second one is switched on. */}
        <span className={styles.location}>{day.location.name}</span>
      </div>

      <DayStrip
        dates={menus.days.map((entry) => entry.date)}
        selected={day.date}
        today={today}
        onSelect={onSelectDate}
      />

      <TierSelect tier={tier} onChange={onSelectTier} />

      <FilterChips filters={filters} onChange={onChangeFilters} onOpenFilters={onOpenFilters} />

      {stale && freshness && <StaleNotice freshness={freshness} />}

      {/* The design shows no count on this screen, so the announcement is for
          screen readers only: filtering otherwise changes the list silently. */}
      <p className={styles.announcement} aria-live="polite">
        {isFiltering(filters) &&
          (visible.length === 1 ? t('showDish') : t('showDishes', { count: visible.length }))}
      </p>

      {day.status === 'closed' || day.items.length === 0 ? (
        <StateCard
          title={t('closedTitle')}
          text={t('closedText')}
          {...(day.nextOpenDate
            ? {
                action: {
                  label: t('showNextDay', {
                    day: formatWeekdayAndDate(day.nextOpenDate, language),
                  }),
                  onClick: () => {
                    onSelectDate(day.nextOpenDate ?? day.date);
                  },
                },
              }
            : {})}
        />
      ) : visible.length === 0 ? (
        <StateCard
          title={t('noMatchTitle')}
          text={t('noMatchText')}
          action={{
            label: t('clearFilters'),
            onClick: () => {
              onChangeFilters({ diet: 'all', excluded: [] });
            },
          }}
        />
      ) : (
        groupByCategory(visible).map((group) => (
          <section key={group.category}>
            <h2 className={styles.groupHeading}>{category(group.category)}</h2>
            <ul className={styles.dishes}>
              {group.items.map((item) => (
                <DishCard key={item.id} item={item} tier={tier} onOpen={onOpenDish} />
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
