import { type ComponentProps, Suspense, useEffect, useState } from 'react';
import type Warning from './WaitingWarning';
import { useHydrated } from '~/components/hydration';
import { lazyPart } from '~/components/lazy-part';
import { Hint } from '~/components/Notice';
import { marks } from '~/offline/marks';
import { messages } from './messages';

/** Stands in if the code that counts is lost: it says what could be so, and lets sign-in go on. */
function Uncounted({ onShown }: ComponentProps<typeof Warning>) {
  useEffect(onShown, [onShown]);
  return <Hint tone="warning">{messages.maybeWaiting}</Hint>;
}

// Loaded only on a device where someone has been signed in, to keep the page small.
const WaitingWarning = lazyPart(() => import('./WaitingWarning'), Uncounted);

/**
 * Signing in as someone else deletes unsent changes, so no passkey is offered
 * until the page has said so, or has found there is nothing to lose.
 */
export function useWaitingWarning(newAccount: boolean) {
  const hydrated = useHydrated();
  const [shown, setShown] = useState(false);
  // With nobody remembered here there is nothing a new sign-in would remove.
  const ask = hydrated && marks.lastSeen() !== null;
  return {
    ready: hydrated && (!ask || shown),
    warning: ask && (
      <Suspense>
        <WaitingWarning newAccount={newAccount} onShown={() => setShown(true)} />
      </Suspense>
    ),
  };
}
