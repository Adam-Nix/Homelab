import { Suspense, lazy } from 'react';

// Very few people ever read it, so its words are fetched only for them.
const HiddenWords = lazy(() => import('./HiddenWords'));

/** Tells an owner that a moderator has hidden their rack. Draws nothing for anyone else. */
export function HiddenNotice({ hidden }: { hidden: boolean | undefined }) {
  return (
    hidden && (
      <Suspense>
        <HiddenWords />
      </Suspense>
    )
  );
}
