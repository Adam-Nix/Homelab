import { type ComponentType, useEffect, useState } from 'react';

/**
 * Tools for trying out failures and sample accounts. The condition is replaced
 * with `false` in production, so neither the panel nor its wording is built.
 */
export function DevPanel() {
  const [Contents, setContents] = useState<ComponentType | null>(null);
  useEffect(() => {
    if (import.meta.env.DEV) {
      void import('./Panel').then(({ Panel }) => setContents(() => Panel));
    }
  }, []);
  return Contents && <Contents />;
}
