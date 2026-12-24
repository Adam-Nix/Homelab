import { dehydrate } from '@tanstack/react-query';
import { createQueryClient } from '~/app/query-client';
import { RouteError } from '~/app/RouteError';
import { loadInBrowser, type RouteData } from '~/app/route-data';
import { loadOnServer } from '~/app/route-data.server';
import { appConfig } from '~/app.config';
import { HomePage } from '~/features/home/HomePage';
import { homeBuilds } from '~/features/home/queries';
import type { Route } from './+types/home';

/**
 * The practice rack matters more than any one part around it, so each query
 * loads on its own and a failure only empties its own section.
 */
export async function loader({ request }: Route.LoaderArgs): Promise<RouteData> {
  const settled = await Promise.allSettled(
    homeBuilds.map((build) => loadOnServer(request, (api) => [build(api)])),
  );
  const dehydrated = dehydrate(createQueryClient());
  for (const result of settled) {
    if (result.status === 'fulfilled') {
      dehydrated.queries.push(...(result.value.dehydrated?.queries ?? []));
    }
  }
  return { dehydrated };
}

export async function clientLoader(): Promise<RouteData> {
  // Each section reports its own failure.
  return loadInBrowser((api) => homeBuilds.map((build) => build(api))).catch(() => ({ dehydrated: null }));
}

export const meta: Route.MetaFunction = () => [
  { title: `${appConfig.tagline} · ${appConfig.name}` },
  { name: 'description', content: appConfig.description },
];

export default function HomeRoute() {
  return <HomePage />;
}

export function ErrorBoundary() {
  return <RouteError />;
}
