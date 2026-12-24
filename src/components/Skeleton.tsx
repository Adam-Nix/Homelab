import { type ReactNode, useEffect, useState } from 'react';
import styles from './Skeleton.module.css';

/**
 * Stands in for content that is on its way. It stays invisible for a moment,
 * because a flash of grey is worse than a short wait.
 */
export function Skeleton({ label, children }: { label: string; children: ReactNode }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 300);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div role="status" className={styles.skeleton} data-showing={slow || undefined}>
      <span className="visuallyHidden">{slow && label}</span>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

/** A bar as tall as a line of text of the given size. */
export function Bone({
  size = 'text',
  length = 'full',
}: {
  size?: 'text' | 'title' | 'unit';
  length?: 'short' | 'half' | 'full';
}) {
  return <span className={styles.bone} data-size={size} data-length={length} />;
}
