import { Suspense } from 'react';
import { redirect } from 'react-router';
import type { GetApi } from '~/api/queries';
import { RouteError } from '~/app/RouteError';
import { loadInBrowser } from '~/app/route-data';
import { loadOnServer } from '~/app/route-data.server';
import { appConfig } from '~/app.config';
import { env } from '~/env.server';
import { ExplorePage } from '~/features/explore/ExplorePage';
import { ExploreSkeleton } from '~/features/explore/ExploreSkeleton';
import { type Filters, explorePath, readFilters } from '~/features/explore/filters';
import { messages } from '~/features/explore/messages';
import { allApps, exploreList, matchingApps, readCursor } from '~/features/explore/queries';
import type { Route } from './+types/explore';

function read(request: Request) {
  const search = new URL(request.url).searchParams;
  return { filters: readFilters(search), cursor: readCursor(search) };
}

const build =
  ({ filters, cursor }: { filters: Filters; cursor: string | undefined }) =>
  (api: GetApi) => [
    exploreList(api, filters, cursor),
    allApps(api),
    ...(filters.q ? [matchingApps(api, filters)] : []),
  ];

/** Whether the service answered 400, as the failure for the page carries it. */
const isRefused = (failure: unknown) =>
  typeof failure === 'object' &&
  failure !== null &&
  'init' in failure &&
  (failure.init as ResponseInit | null)?.status === 400;

export async function loader({ request }: Route.LoaderArgs) {
  const address = read(request);
  const { dehydrated } = await loadOnServer(request, build(address)).catch((failure: unknown) => {
    // A cursor goes stale, or was never one. The list then starts from the first page.
    if (address.cursor && isRefused(failure)) throw redirect(explorePath(address.filters));
    throw failure;
  });
  const url = `${env.siteOrigin || new URL(request.url).origin}/explore`;
  return { dehydrated, url, paged: address.cursor !== undefined };
}

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const address = read(request);
  // A failure here would replace the whole page and what was typed. The list shows its own.
  await loadInBrowser(build(address)).catch(() => undefined);
  return { dehydrated: null, url: null, paged: address.cursor !== undefined };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return [
    { title: `${messages.title} · ${appConfig.name}` },
    { name: 'description', content: messages.description },
    // Every filtered view counts as the one page, and pages further down are not listed.
    ...(loaderData?.paged ? [{ name: 'robots', content: 'noindex' }] : []),
    ...(loaderData?.url && !loaderData.paged
      ? [{ tagName: 'link', rel: 'canonical', href: loaderData.url }]
      : []),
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
