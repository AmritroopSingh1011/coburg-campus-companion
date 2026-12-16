import { useTranslation } from '../i18n/LanguageContext.tsx';
import { formatDayAndMonth, formatWeekday } from '../lib/format.ts';
import styles from './DayStrip.module.css';

type DayStripProps = {
  dates: string[];
  selected: string;
  today: string;
  onSelect: (date: string) => void;
};

export function DayStrip({ dates, selected, today, onSelect }: DayStripProps) {
  const { t, language } = useTranslation();

  return (
    <nav className={styles.strip} aria-label={t('chooseDay')}>
      {dates.map((date) => (
        <button
          key={date}
          type="button"
          className={styles.day}
          aria-current={date === selected ? 'date' : undefined}
          onClick={() => {
            onSelect(date);
          }}
        >
          <span className={styles.weekday}>
            {date === today ? t('today') : formatWeekday(date, language, 'short')}
          </span>
          <span className={styles.date}>{formatDayAndMonth(date)}</span>
        </button>
      ))}
    </nav>
  );
}
