import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { isRouteErrorResponse, useLocation, useRevalidator, useRouteError } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { ApiError, OfflineError } from '~/api/errors';
import { Button, ButtonLink } from '~/components/Button';
import type { IconName } from '~/components/Icon';
import { State } from '~/components/Notice';
import { useHydrated } from '~/components/hydration';
import { reloadPage } from '~/offline/reload';
import { messages } from './messages';
import type { RouteFailure } from './route-data';
import { signInPath } from './session';

interface Seen {
  status: number;
  offline: boolean;
  reference: string | null;
}

function look(error: unknown): Seen {
  if (isRouteErrorResponse(error)) {
    const failure = error.data as Partial<RouteFailure> | null;
    return {
      status: error.status,
      offline: failure?.kind === 'offline',
      reference: failure?.reference ?? null,
    };
  }
  if (error instanceof ApiError) {
    return { status: error.status, offline: false, reference: error.problem.reference ?? null };
  }
  return { status: 500, offline: error instanceof OfflineError, reference: null };
}

type Copy = Partial<Record<keyof typeof messages.errors, { title: string; body: string }>>;

/** Shown in place of a page that could not load. The shell around it stays usable. */
export function RouteError({ copy = {} }: { copy?: Copy }) {
  const { status, offline, reference } = look(useRouteError());
  const location = useLocation();
  const revalidator = useRevalidator();
  const client = useQueryClient();
  const [checking, setChecking] = useState(false);
  const hydrated = useHydrated();

  async function retry() {
    setChecking(true);
    try {
      await browserApi();
    } catch {
      // Safari never asks again for code it failed to load, so only a new page will do.
      if (navigator.onLine) {
        reloadPage();
        return;
      }
    }
    setChecking(false);
    void client.resetQueries({ predicate: (query) => query.state.status === 'error' });
    void revalidator.revalidate();
  }

  const kind: keyof typeof messages.errors = offline
    ? 'offline'
    : status === 404
      ? 'missing'
      : status === 401
        ? 'signedOut'
        : status === 403
          ? 'refused'
          : status === 429
            ? 'tooMany'
            : 'broken';
  const icons: Record<typeof kind, IconName> = {
    offline: 'offline',
    missing: 'explore',
    signedOut: 'key',
    refused: 'passwords',
    tooMany: 'wait',
    broken: 'warning',
  };
  const text = copy[kind] ?? messages.errors[kind];
  const canRetry = kind === 'offline' || kind === 'broken' || kind === 'tooMany';

  return (
    <>
      <title>{messages.pageTitle(text.title)}</title>
      <State
        icon={icons[kind]}
        level={1}
        title={text.title}
        actions={
          <>
            {canRetry && !hydrated && (
              // Works before the script has arrived, and without it.
              <ButtonLink look="main" to={location.pathname + location.search} reloadDocument>
                {messages.tryAgain}
              </ButtonLink>
            )}
            {canRetry && hydrated && (
              <Button
                look="main"
                busy={checking || revalidator.state === 'loading'}
                onClick={() => void retry()}
              >
                {messages.tryAgain}
              </Button>
            )}
            {kind === 'signedOut' && (
              <ButtonLink look="main" to={signInPath(location.pathname + location.search)}>
                {messages.nav.signIn}
              </ButtonLink>
            )}
            {kind === 'missing' && (
              <ButtonLink look="main" to="/explore">
                {messages.goExplore}
              </ButtonLink>
            )}
            <ButtonLink to="/">{messages.goHome}</ButtonLink>
          </>
        }
      >
        <p>{text.body}</p>
        {reference && kind === 'broken' && <p>{messages.reference(reference)}</p>}
      </State>
    </>
  );
}
