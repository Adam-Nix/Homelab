import { StrictMode, startTransition } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { isRouteErrorResponse } from 'react-router';
import { HydratedRouter } from 'react-router/dom';
import { ApiError, OfflineError } from '~/api/errors';

/** Refusals and lost connections have a screen of their own. Anything else is a fault worth seeing. */
function report(error: unknown) {
  if (error instanceof ApiError || error instanceof OfflineError || isRouteErrorResponse(error)) return;
  console.error(error);
}

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter onError={report} />
    </StrictMode>,
    { onCaughtError: report },
  );
});
