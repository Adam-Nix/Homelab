import { dehydrate } from '@tanstack/react-query';
import { apiFor } from '~/api/server-client.server';
import { createQueryClient } from './query-client';
import { type BuildQueries, type RouteData, runQueries, toRouteFailure } from './route-data';

/** For a route's `loader`: runs the queries for this request and hands the results to the browser. */
export async function loadOnServer(request: Request, build: BuildQueries): Promise<RouteData> {
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { retry: false } });
  const api = apiFor(request);
  try {
    await runQueries(
      client,
      build(() => api),
    );
  } catch (error) {
    throw toRouteFailure(error);
  }
  return { dehydrated: dehydrate(client) };
}
