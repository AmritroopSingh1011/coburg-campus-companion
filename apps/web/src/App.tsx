import { LanguageSwitch } from './components/LanguageSwitch.tsx';
import { LanguageProvider, useTranslation } from './i18n/LanguageContext.tsx';

function Header() {
  const { t } = useTranslation();
  return (
    <header>
      <h1>{t('appName')}</h1>
      <LanguageSwitch />
    </header>
  );
}

export function App() {
  return (
    <LanguageProvider>
      <main>
        <Header />
      </main>
    </LanguageProvider>
  );
}
