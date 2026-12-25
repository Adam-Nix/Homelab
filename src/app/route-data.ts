import { newId } from '~/rules/new-id';
import type { DehydratedState, QueryClient } from '@tanstack/react-query';
import { data } from 'react-router';
import { ApiError, OfflineError } from '~/api/errors';
import { browserApi } from '~/api/browser-client';
import type { GetApi } from '~/api/queries';
import { browserQueryClient } from './query-client';

/** What a route's error boundary receives. Plain data, so it survives the trip from the server. */
export interface RouteFailure {
  kind: 'refused' | 'offline' | 'broken';
  reference: string;
  problemType?: string;
}

export function toRouteFailure(error: unknown) {
  if (error instanceof ApiError) {
    const failure: RouteFailure = {
      kind: 'refused',
      reference: error.problem.reference ?? newId().slice(0, 8),
      problemType: error.problem.type,
    };
    return data(failure, { status: error.status });
  }
  const offline = error instanceof OfflineError;
  const failure: RouteFailure = {
    kind: offline ? 'offline' : 'broken',
    reference: newId().slice(0, 8),
  };
  return data(failure, { status: offline ? 503 : 502 });
}

/**
 * Infinite and plain queries load through different methods and their types do
 * not overlap, so this is the one place that tells them apart.
 */
export type LoadableQuery = object;
export type BuildQueries = (api: GetApi) => LoadableQuery[];

export async function runQueries(client: QueryClient, options: LoadableQuery[]) {
  await Promise.all(
    options.map((one) =>
      'getNextPageParam' in one ? client.infiniteQuery(one as never) : client.query(one as never),
    ),
  );
}

export interface RouteData {
  dehydrated: DehydratedState | null;
}

/** Long enough for most answers. After this the screen shows its skeleton and waits there. */
const patience = 300;

/** For a route's `clientLoader`: fills the browser's cache before the screen shows. */
export async function loadInBrowser(build: BuildQueries): Promise<RouteData> {
  const loading = runQueries(browserQueryClient(), build(browserApi));
  // A late failure is reported by the screen, which waits on the same queries.
  loading.catch(() => undefined);
  try {
    await Promise.race([loading, new Promise((resolve) => setTimeout(resolve, patience))]);
  } catch (error) {
    throw toRouteFailure(error);
  }
  return { dehydrated: null };
}
