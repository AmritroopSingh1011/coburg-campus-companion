import { AllergenWarning } from '../components/AllergenWarning.tsx';
import { useTranslation } from '../i18n/LanguageContext.tsx';
import { codedName, dishName, priceOf } from '../lib/dish.ts';
import { formatPrice, formatWeekdayAndDate } from '../lib/format.ts';
import { freshnessOf } from '../lib/freshness.ts';
import { TIERS, type Allergen, type MenuDay, type MenuItem, type Tier } from '../types/menu.ts';
import styles from './DishPage.module.css';

type DishPageProps = {
  day: MenuDay;
  item: MenuItem;
  tier: Tier;
  today: string;
  allergens: Allergen[];
  onBack: () => void;
};

export function DishPage({ day, item, tier, today, allergens, onBack }: DishPageProps) {
  const { t, language, category, allergen: shortLabel } = useTranslation();
  const freshness = day.importedAt ? freshnessOf(day.importedAt, today) : null;
  const parentOf = (code: string) => allergens.find((entry) => entry.code === code);

  return (
    <>
      <button type="button" className={styles.back} onClick={onBack}>
        <span aria-hidden="true">‹</span> {category(item.category)} ·{' '}
        {formatWeekdayAndDate(day.date, language)}
      </button>

      <h2 className={styles.name}>{dishName(item, language)}</h2>
      <p className={styles.location}>{day.location.name}</p>

      <section className={styles.card}>
        <h3 className={styles.heading}>{t('prices')}</h3>
        <ul className={styles.prices}>
          {TIERS.map((option) => {
            const amount = priceOf(item, option);
            const selected = option === tier;
            return (
              <li key={option} className={selected ? styles.selectedPrice : styles.price}>
                <span>
                  {t(`tier.${option}`)}
                  {selected && <span className={styles.yours}> ({t('yourChoice')})</span>}
                </span>
                <span className={styles.amount}>{amount === null ? '—' : formatPrice(amount)}</span>
              </li>
            );
          })}
        </ul>
        {item.priceUnit === 'per_100g' && <p className={styles.unit}>{t('perHundredGrams')}</p>}
      </section>

      <section className={styles.card}>
        <h3 className={styles.heading}>{t('allergens')}</h3>
        {item.allergenInfo === 'complete' && item.allergens.length > 0 ? (
          <ul className={styles.codes}>
            {item.allergens.map((entry) => {
              const parent = entry.parentCode === null ? null : parentOf(entry.parentCode);
              return (
                <li key={entry.code} className={styles.codeRow}>
                  <span className={styles.chip}>{entry.code}</span>
                  <span>
                    {/* The full legal wording here, not the short label the
                        cards and the filter list use. */}
                    {codedName(entry, language)}
                    {parent && (
                      <span className={styles.parent}>
                        {' · '}
                        {t('belongsTo', {
                          name: codedName(parent, language),
                          code: parent.code,
                        })}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <>
            <AllergenWarning />
            <p className={styles.warnText}>{t('allergensUnknownText')}</p>
            <p className={styles.hint}>{t('allergensHiddenWhenFiltering')}</p>
            {item.unknownCodes.length > 0 && (
              <p className={styles.hint}>
                {item.unknownCodes
                  .map((code) => `${shortLabel(code, code)} (${code})`)
                  .join(' · ')}
              </p>
            )}
          </>
        )}
      </section>

      {item.additives.length > 0 && (
        <section className={styles.card}>
          <h3 className={styles.heading}>{t('additivesHeading')}</h3>
          <p className={styles.hint}>{t('additivesInfoOnly')}</p>
          <ul className={styles.codes}>
            {item.additives.map((entry) => (
              <li key={entry.code}>
                {entry.code} – {codedName(entry, language)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {freshness && (
        <p className={styles.source}>
          {t('sourceNote', { updated: t(freshness.key, freshness.values) })}
        </p>
      )}
    </>
  );
}
