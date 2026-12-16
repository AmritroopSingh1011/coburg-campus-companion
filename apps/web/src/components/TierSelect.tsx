import { useId } from 'react';
import { useTranslation } from '../i18n/LanguageContext.tsx';
import { TIERS, type Tier } from '../types/menu.ts';
import styles from './TierSelect.module.css';

type TierSelectProps = {
  tier: Tier;
  onChange: (tier: Tier) => void;
};

export function TierSelect({ tier, onChange }: TierSelectProps) {
  const { t } = useTranslation();
  const id = useId();

  return (
    <div className={styles.row}>
      <label className={styles.label} htmlFor={id}>
        {t('pricesFor')}
      </label>
      <select
        id={id}
        className={styles.select}
        value={tier}
        onChange={(event) => {
          onChange(event.target.value as Tier);
        }}
      >
        {TIERS.map((option) => (
          <option key={option} value={option}>
            {t(`tier.${option}`)}
          </option>
        ))}
      </select>
    </div>
  );
}
