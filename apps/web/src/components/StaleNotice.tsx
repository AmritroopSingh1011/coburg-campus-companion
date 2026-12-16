import { useTranslation } from '../i18n/LanguageContext.tsx';
import type { Freshness } from '../lib/freshness.ts';
import styles from './StaleNotice.module.css';

/**
 * FR-9: data past its refresh interval is still shown, with its age. Hiding it
 * would leave the student with nothing; NFR-5 says the last good import stays
 * readable when the source is unreachable.
 */
export function StaleNotice({ freshness }: { freshness: Freshness }) {
  const { t } = useTranslation();

  return (
    <p className={styles.bar}>
      <svg
        className={styles.icon}
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        aria-hidden="true"
      >
        <circle cx="8" cy="8" r="6.4" />
        <path d="M8 4.4V8l2.4 1.6" strokeLinecap="round" />
      </svg>
      <span>
        <span className={styles.when}>{t(freshness.key, freshness.values)}.</span>{' '}
        {t('staleText')}
      </span>
    </p>
  );
}
