import { LanguageSwitch } from './components/LanguageSwitch.tsx';
import { useAllergens } from './hooks/useAllergens.ts';
import { useMenus } from './hooks/useMenus.ts';
import { useRoute } from './hooks/useRoute.ts';
import { useStoredState } from './hooks/useStoredState.ts';
import { LanguageProvider, useTranslation } from './i18n/LanguageContext.tsx';
import { acceptFilters, applyFilters, NO_FILTERS, type Filters } from './lib/filters.ts';
import { berlinToday } from './lib/format.ts';
import { STORAGE_KEYS } from './lib/storage.ts';
import { DishPage } from './pages/DishPage.tsx';
import { FiltersPage } from './pages/FiltersPage.tsx';
import { TodayPage } from './pages/TodayPage.tsx';
import { TIERS, type Tier } from './types/menu.ts';
import styles from './App.module.css';

function acceptTier(value: unknown): Tier | null {
  return TIERS.includes(value as Tier) ? (value as Tier) : null;
}

function Shell() {
  const { t } = useTranslation();
  const [route, navigate] = useRoute();
  const menus = useMenus();
  const allergens = useAllergens();
  const [tier, setTier] = useStoredState<Tier>(STORAGE_KEYS.tier, acceptTier, 'student');
  const [filters, setFilters] = useStoredState<Filters>(
    STORAGE_KEYS.diet,
    acceptFilters,
    NO_FILTERS,
  );

  const today = berlinToday();
  const selectedDate = route.date ?? today;

  const day =
    menus.status === 'ready'
      ? menus.days.find((entry) => entry.date === selectedDate)
      : undefined;
  const matchCount = day ? applyFilters(day.items, filters, allergens).length : 0;
  const openDish =
    route.dish === null ? null : (day?.items.find((item) => item.id === route.dish) ?? null);

  return (
    <>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>{t('appName')}</h1>
          <p className={styles.place}>{t('appPlace')}</p>
        </div>
        <LanguageSwitch />
      </header>

      <main>
        {openDish && day ? (
          <DishPage
            day={day}
            item={openDish}
            tier={tier}
            today={today}
            allergens={allergens}
            onBack={() => {
              navigate({ dish: null });
            }}
          />
        ) : route.filters ? (
          <FiltersPage
            allergens={allergens}
            filters={filters}
            matchCount={matchCount}
            onChange={setFilters}
            onClose={() => {
              navigate({ filters: false });
            }}
          />
        ) : (
          <TodayPage
            menus={menus}
            today={today}
            selectedDate={selectedDate}
            tier={tier}
            filters={filters}
            allergens={allergens}
            onSelectDate={(date) => {
              navigate({ date });
            }}
            onSelectTier={setTier}
            onChangeFilters={setFilters}
            onOpenFilters={() => {
              navigate({ filters: true });
            }}
            onOpenDish={(dish) => {
              navigate({ dish });
            }}
          />
        )}
      </main>

      <footer className={styles.footer}>
        <p className={styles.note}>{t('allergenNote')}</p>
        <p className={styles.small}>{t('notOfficial')}</p>
      </footer>
    </>
  );
}

export function App() {
  return (
    <LanguageProvider>
      <Shell />
    </LanguageProvider>
  );
}
