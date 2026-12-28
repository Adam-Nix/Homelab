import { type ComponentProps, Suspense } from 'react';
import { lazyPart } from '~/components/lazy-part';
import type { WantButton } from '~/features/wants/WantButton';
import styles from '~/features/wants/WantButton.module.css';

const load = () => import('~/features/wants/WantButton').then((all) => ({ default: all.WantButton }));
const Fetched = lazyPart(load, () => null);

/** Has the button ready for when an app is opened. If that fails it is asked for again then. */
export const fetchWantButton = () => void load().catch(() => undefined);

/** Only seen once an app is open, so it is no part of what a first visit waits for. */
export function WantLater(props: ComponentProps<typeof WantButton>) {
  return (
    // Used here too, so that the styles come with the page and not after the button.
    <Suspense fallback={<div className={styles.want} />}>
      <Fetched {...props} />
    </Suspense>
  );
}
