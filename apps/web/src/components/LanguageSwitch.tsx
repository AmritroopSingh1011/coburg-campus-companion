import { useTranslation } from '../i18n/LanguageContext.tsx';
import { LANGUAGES } from '../i18n/messages.ts';
import styles from './LanguageSwitch.module.css';

export function LanguageSwitch() {
  const { language, setLanguage, t } = useTranslation();

  return (
    <div className={styles.switch} role="group" aria-label={t('language')}>
      {LANGUAGES.map((option) => (
        <button
          key={option}
          type="button"
          className={styles.option}
          aria-pressed={option === language}
          onClick={() => {
            setLanguage(option);
          }}
        >
          {option.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
