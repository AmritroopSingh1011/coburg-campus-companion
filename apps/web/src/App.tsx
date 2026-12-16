import { LanguageSwitch } from './components/LanguageSwitch.tsx';
import { useMenus } from './hooks/useMenus.ts';
import { useRoute } from './hooks/useRoute.ts';
import { useStoredState } from './hooks/useStoredState.ts';
import { LanguageProvider, useTranslation } from './i18n/LanguageContext.tsx';
import { berlinToday } from './lib/format.ts';
import { STORAGE_KEYS } from './lib/storage.ts';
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
  const [tier, setTier] = useStoredState<Tier>(STORAGE_KEYS.tier, acceptTier, 'student');

  const today = berlinToday();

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
        <TodayPage
          menus={menus}
          today={today}
          selectedDate={route.date ?? today}
          tier={tier}
          onSelectDate={(date) => {
            navigate({ date });
          }}
          onSelectTier={setTier}
          onOpenDish={(dish) => {
            navigate({ dish });
          }}
        />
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
