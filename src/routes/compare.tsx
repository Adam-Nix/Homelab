import { Suspense } from 'react';
import { data, redirect, useParams, useRouteError, isRouteErrorResponse } from 'react-router';
import { ApiError } from '~/api/errors';
import type { ApiResult } from '~/api/client';
import type { Comparison } from '~/api/contract/racks';
import { type GetApi, keys, queries } from '~/api/queries';
import { browserQueryClient } from '~/app/query-client';
import { RouteError } from '~/app/RouteError';
import { loadInBrowser } from '~/app/route-data';
import { loadOnServer } from '~/app/route-data.server';
import { appConfig } from '~/app.config';
import { env } from '~/env.server';
import { ChangeSides } from '~/features/compare/ChangeSides';
import { ComparePage } from '~/features/compare/ComparePage';
import { CompareSkeleton } from '~/features/compare/CompareSkeleton';
import { SameRack } from '~/features/compare/SameRack';
import { comparePath, readHandle } from '~/features/compare/handles';
import { messages } from '~/features/compare/messages';
import type { Route } from './+types/compare';

function readAddress(params: { a: string; b: string }, url: string) {
  const a = readHandle(params.a);
  const b = readHandle(params.b);
  // The form without script lands here with the new handles in the query.
  const query = new URL(url).searchParams;
  if (query.has('a') || query.has('b')) {
    const nextA = readHandle(query.get('a') ?? '') ?? a;
    const nextB = readHandle(query.get('b') ?? '') ?? b;
    if (nextA && nextB) throw redirect(comparePath(nextA, nextB));
  }
  if (!a || !b) throw data(null, { status: 404 });
  return { a, b };
}

const build = (a: string, b: string) => (api: GetApi) => (a === b ? [] : [queries.compare(api, a, b)]);

const preview = ({ a, b, shared }: Comparison) => ({
  title: messages.metaTitle(a.owner.displayName, b.owner.displayName),
  description: messages.metaDescription(a.owner.displayName, b.owner.displayName, shared.length),
});

export async function loader({ request, params }: Route.LoaderArgs) {
  const { a, b } = readAddress(params, request.url);
  const { dehydrated } = await loadOnServer(request, build(a, b));
  const saved = dehydrated?.queries.find(({ queryKey }) => queryKey[0] === keys.compare(a, b)[0]);
  const comparison = (saved?.state.data as { data: Comparison } | undefined)?.data;
  const origin = env.siteOrigin || new URL(request.url).origin;
  return {
    dehydrated,
    a,
    b,
    preview: comparison ? preview(comparison) : null,
    url: `${origin}${comparePath(a, b)}`,
  };
}

export async function clientLoader({ request, params }: Route.ClientLoaderArgs) {
  const { a, b } = readAddress(params, request.url);
  const loaded = await loadInBrowser(build(a, b));
  const found = browserQueryClient().getQueryData<ApiResult<Comparison>>(keys.compare(a, b))?.data;
  return { ...loaded, a, b, preview: found ? preview(found) : null, url: null };
}

export function meta({ loaderData }: Route.MetaArgs) {
  const shown = loaderData?.preview;
  return [
    { title: `${shown?.title ?? messages.self.metaTitle} · ${appConfig.name}` },
    ...(shown ? [{ name: 'description', content: shown.description }] : []),
    ...(loaderData?.url ? [{ tagName: 'link', rel: 'canonical', href: loaderData.url }] : []),
  ];
}

export default function CompareRoute({ loaderData }: Route.ComponentProps) {
  const { a, b } = loaderData;
  if (a === b) return <SameRack key={a} handle={a} />;
  return (
    <Suspense fallback={<CompareSkeleton />}>
      <ComparePage key={comparePath(a, b)} a={a} b={b} />
    </Suspense>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const { a = '', b = '' } = useParams();
  // A quick "not there" comes from the loader, a slow one from the screen's own query.
  const missing = (isRouteErrorResponse(error) || error instanceof ApiError) && error.status === 404;
  return (
    <>
      <RouteError copy={{ missing: messages.missing }} />
      {missing && <ChangeSides key={`${a}/${b}`} a={a} b={b} />}
    </>
  );
}
