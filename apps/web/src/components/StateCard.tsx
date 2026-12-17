import type { ReactNode } from 'react';
import styles from './StateCard.module.css';

type StateCardProps = {
  title: string;
  text: string;
  action?: { label: string; onClick: () => void };
  children?: ReactNode;
};

/** The one shape every "nothing to show" screen uses (UI_DESIGN 4.4). */
export function StateCard({ title, text, action, children }: StateCardProps) {
  return (
    <section className={styles.card}>
      <h2 className={styles.title}>{title}</h2>
      <p className={styles.text}>{text}</p>
      {children}
      {action && (
        <button type="button" className={styles.action} onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </section>
  );
}
