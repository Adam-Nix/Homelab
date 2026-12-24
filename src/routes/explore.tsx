import { Suspense } from 'react';
import { type GetApi, lists } from '~/api/queries';
import { RouteError } from '~/app/RouteError';
import { loadInBrowser } from '~/app/route-data';
import { loadOnServer } from '~/app/route-data.server';
import { appConfig } from '~/app.config';
import { env } from '~/env.server';
import { ExplorePage } from '~/features/explore/ExplorePage';
import { ExploreSkeleton } from '~/features/explore/ExploreSkeleton';
import { type Filters, readFilters } from '~/features/explore/filters';
import { messages } from '~/features/explore/messages';
import { allApps, matchingApps } from '~/features/explore/queries';
import type { Route } from './+types/explore';

const read = (request: Request) => readFilters(new URL(request.url).searchParams);

const build = (filters: Filters) => (api: GetApi) => [
  lists.explore(api, filters),
  allApps(api),
  ...(filters.q ? [matchingApps(api, filters)] : []),
];

export async function loader({ request }: Route.LoaderArgs) {
  const { dehydrated } = await loadOnServer(request, build(read(request)));
  return { dehydrated, url: `${env.siteOrigin || new URL(request.url).origin}/explore` };
}

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  return { ...(await loadInBrowser(build(read(request)))), url: null };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return [
    { title: `${messages.title} · ${appConfig.name}` },
    { name: 'description', content: messages.description },
    // Every filtered view counts as the one page.
    ...(loaderData?.url ? [{ tagName: 'link', rel: 'canonical', href: loaderData.url }] : []),
  ];
}

export default function ExploreRoute() {
  return (
    <Suspense fallback={<ExploreSkeleton />}>
      <ExplorePage />
    </Suspense>
  );
}

export function ErrorBoundary() {
  return <RouteError />;
}
