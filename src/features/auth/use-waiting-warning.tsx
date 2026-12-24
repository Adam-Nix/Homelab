import { Suspense, lazy, useState } from 'react';
import { useHydrated } from '~/components/hydration';
import { marks } from '~/offline/marks';

// Loaded only on a device where someone has been signed in, to keep the page small.
const WaitingWarning = lazy(() => import('./WaitingWarning'));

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
