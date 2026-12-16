import { useTranslation } from '../i18n/LanguageContext.tsx';
import styles from './Skeleton.module.css';

/** Cards in the shape of the real ones, never a bare spinner (UI_DESIGN 4.4). */
export function Skeleton({ count = 4 }: { count?: number }) {
  const { t } = useTranslation();

  return (
    <ul className={styles.list} aria-busy="true" aria-label={t('loading')}>
      {Array.from({ length: count }, (_, index) => (
        <li key={index} className={styles.card} />
      ))}
    </ul>
  );
}
