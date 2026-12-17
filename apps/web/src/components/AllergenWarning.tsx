import { useTranslation } from '../i18n/LanguageContext.tsx';
import styles from './AllergenWarning.module.css';

/**
 * NFR-21: the warning is never colour alone. The text carries the meaning and
 * the icon is decorative, so a screen reader and a colour-blind reader both
 * get the same message.
 */
export function AllergenWarning() {
  const { t } = useTranslation();

  return (
    <p className={styles.badge}>
      <svg
        className={styles.icon}
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M8 1.5 15 14H1L8 1.5Zm0 4a.9.9 0 0 0-.9 1l.3 3.2a.6.6 0 0 0 1.2 0l.3-3.2A.9.9 0 0 0 8 5.5Zm0 5.4a.95.95 0 1 0 0 1.9.95.95 0 0 0 0-1.9Z" />
      </svg>
      {t('allergensUnknown')}
    </p>
  );
}
