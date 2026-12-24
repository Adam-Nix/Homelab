import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import styles from './Notice.module.css';

interface StateProps {
  icon: IconName;
  title: string;
  /** Use level 1 when this fills the page. */
  level?: 1 | 2 | 3;
  children?: ReactNode;
  actions?: ReactNode;
}

/** An empty, failed or refused state: what happened, then what to do next. */
export function State({ icon, title, level = 2, children, actions }: StateProps) {
  const Heading = `h${level}` as const;
  return (
    <div className={styles.state}>
      <span className={styles.plate}>
        <Icon name={icon} size="l" />
      </span>
      <div className={styles.words}>
        <Heading tabIndex={level === 1 ? -1 : undefined}>{title}</Heading>
        {children}
        {actions && <div className={styles.actions}>{actions}</div>}
      </div>
    </div>
  );
}

/** A line of guidance or trouble beside the thing it is about. */
export function Hint({
  tone = 'quiet',
  id,
  children,
}: {
  tone?: 'quiet' | 'warning' | 'error';
  id?: string;
  children: ReactNode;
}) {
  return (
    <p className={styles.hint} data-tone={tone} id={id}>
      {tone !== 'quiet' && <Icon name="warning" size="s" />}
      <span>{children}</span>
    </p>
  );
}
