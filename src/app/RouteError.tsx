import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { isRouteErrorResponse, useLocation, useNavigate, useNavigation, useRouteError } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { ApiError, OfflineError } from '~/api/errors';
import { ButtonLink } from '~/components/Button';
import type { IconName } from '~/components/Icon';
import { State } from '~/components/Notice';
import { reloadPage } from '~/offline/reload';
import { messages } from './messages';
import type { RouteFailure } from './route-data';
import { focusHeading } from './focus-heading';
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
  const navigate = useNavigate();
  const navigation = useNavigation();
  const client = useQueryClient();
  const [checking, setChecking] = useState(false);
  const busy = checking || navigation.state === 'loading';
  const retried = useRef(false);

  // Once the page is there, the pressed link is gone and focus with it.
  useEffect(
    () => () => {
      if (retried.current && document.activeElement === document.body) focusHeading();
    },
    [],
  );

  async function retry() {
    setChecking(true);
    retried.current = true;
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
    // Not `revalidate()`: the router keeps the old error if the answer comes before it has drawn the wait.
    void navigate(location, { replace: true, state: location.state as unknown, preventScrollReset: true });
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
            {canRetry && (
              // A real link to this page, so it works before the script has arrived and without it.
              <ButtonLink
                look="main"
                to={location.pathname + location.search}
                reloadDocument
                aria-busy={busy || undefined}
                onClick={(event) => {
                  if (event.ctrlKey || event.metaKey || event.shiftKey) return;
                  event.preventDefault();
                  if (!busy) void retry();
                }}
              >
                {messages.tryAgain}
              </ButtonLink>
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
