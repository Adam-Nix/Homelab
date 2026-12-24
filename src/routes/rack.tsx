import { Suspense } from 'react';
import { type ShouldRevalidateFunctionArgs, data } from 'react-router';
import type { ApiResult } from '~/api/client';
import type { Rack } from '~/api/contract/racks';
import { type GetApi, keys, queries } from '~/api/queries';
import { browserQueryClient } from '~/app/query-client';
import { RouteError } from '~/app/RouteError';
import { loadInBrowser } from '~/app/route-data';
import { loadOnServer } from '~/app/route-data.server';
import { appConfig } from '~/app.config';
import { env } from '~/env.server';
import { RackPage } from '~/features/rack/RackPage';
import { RackSkeleton } from '~/features/rack/RackSkeleton';
import { messages } from '~/features/rack/messages';
import type { Route } from './+types/rack';

function readAddress(at: string, url: string) {
  // Every one-part address without a page of its own ends up here.
  if (!/^@[a-z0-9-]{2,30}$/i.test(at)) throw data(null, { status: 404 });
  return { handle: at.slice(1).toLowerCase(), linkKey: new URL(url).searchParams.get('key') ?? undefined };
}

const build = (handle: string, linkKey?: string) => (api: GetApi) => [queries.rack(api, handle, linkKey)];

export async function loader({ request, params }: Route.LoaderArgs) {
  const { handle, linkKey } = readAddress(params.at, request.url);
  const { dehydrated } = await loadOnServer(request, build(handle, linkKey));
  const saved = dehydrated?.queries.find(({ queryKey }) => queryKey[1] === keys.rack(handle)[1]);
  const { owner, items, visibility } = (saved?.state.data as { data: Rack }).data;
  const origin = env.siteOrigin || new URL(request.url).origin;
  return {
    dehydrated,
    handle,
    linkKey,
    preview: {
      title: messages.title(owner.displayName, owner.handle),
      description: messages.description(
        owner.displayName,
        items.length,
        items.slice(0, 3).map((item) => item.app.name),
      ),
      url: `${origin}/@${handle}`,
      image: visibility === 'public' ? `${origin}/og/${handle}.png` : null,
    },
  };
}

export async function clientLoader({ request, params }: Route.ClientLoaderArgs) {
  const { handle, linkKey } = readAddress(params.at, request.url);
  const loaded = await loadInBrowser(build(handle, linkKey));
  // Not there yet when the service is slow. The handle stands in for the name.
  const rack = browserQueryClient().getQueryData<ApiResult<Rack>>(keys.rack(handle))?.data;
  return { ...loaded, handle, linkKey, preview: null, name: rack?.owner.displayName };
}

/** Opening a unit only changes the address; the rack is already here. */
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  const same =
    currentUrl.pathname === nextUrl.pathname &&
    currentUrl.searchParams.get('key') === nextUrl.searchParams.get('key') &&
    currentUrl.search !== nextUrl.search;
  return same ? false : defaultShouldRevalidate;
}

export function meta({ loaderData }: Route.MetaArgs) {
  // The error screen brings its own title.
  if (!loaderData) return [];
  const { preview } = loaderData;
  if (!preview) {
    const name = 'name' in loaderData ? loaderData.name : null;
    const title = name ? messages.title(name, loaderData.handle) : `@${loaderData.handle}`;
    return [{ title: `${title} · ${appConfig.name}` }];
  }
  const { title, description, url, image } = preview;
  return [
    { title: `${title} · ${appConfig.name}` },
    { name: 'description', content: description },
    { tagName: 'link', rel: 'canonical', href: url },
    ...(image
      ? [
          { property: 'og:title', content: title },
          { property: 'og:description', content: description },
          { property: 'og:type', content: 'profile' },
          { property: 'og:url', content: url },
          { property: 'og:image', content: image },
          { property: 'og:image:width', content: '1200' },
          { property: 'og:image:height', content: '630' },
          { property: 'og:image:alt', content: description },
          { name: 'twitter:card', content: 'summary_large_image' },
        ]
      : // Link-only racks are readable by whoever has the link, but never advertised.
        [{ name: 'robots', content: 'noindex' }]),
  ];
}

export default function RackRoute({ loaderData }: Route.ComponentProps) {
  return (
    <Suspense fallback={<RackSkeleton />}>
      <RackPage handle={loaderData.handle} linkKey={loaderData.linkKey} />
    </Suspense>
  );
}

export function ErrorBoundary() {
  return <RouteError copy={{ missing: messages.missing }} />;
}
