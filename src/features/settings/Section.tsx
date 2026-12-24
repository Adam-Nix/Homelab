import { type ComponentProps, type ReactNode } from 'react';
import styles from './settings.module.css';

interface SectionProps extends Pick<ComponentProps<'h2'>, 'ref'> {
  id: string;
  title: string;
  danger?: boolean;
  children: ReactNode;
}

/** One part of Settings. Each saves on its own and says how that went. */
export function Section({ id, title, danger, children, ref }: SectionProps) {
  return (
    <section
      id={id}
      className={danger ? `${styles.section} ${styles.danger}` : styles.section}
      aria-labelledby={`${id}-title`}
    >
      <h2 id={`${id}-title`} ref={ref} tabIndex={-1}>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Status({ children }: { children: ReactNode }) {
  return (
    <p role="status" className={styles.status}>
      {children}
    </p>
  );
}
