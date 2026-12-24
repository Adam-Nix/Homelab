import { Suspense } from 'react';
import { data } from 'react-router';
import type { ApiResult } from '~/api/client';
import type { AppPage } from '~/api/contract/catalogue';
import { type GetApi, keys, queries } from '~/api/queries';
import { browserQueryClient } from '~/app/query-client';
import { RouteError } from '~/app/RouteError';
import { loadInBrowser } from '~/app/route-data';
import { loadOnServer } from '~/app/route-data.server';
import { appConfig } from '~/app.config';
import { env } from '~/env.server';
import { AppPageView } from '~/features/app-page/AppPageView';
import { AppSkeleton } from '~/features/app-page/AppSkeleton';
import { messages } from '~/features/app-page/messages';
import type { Route } from './+types/app';

function readSlug(slug: string) {
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)) throw data(null, { status: 404 });
  return slug;
}

const build = (slug: string) => (api: GetApi) => [queries.app(api, slug)];

/** What the title and description are made from. */
const preview = (page: AppPage) => ({
  name: page.app.name,
  description: messages.describe(page.app.summary, page.racks.status === 'ok' ? page.racks.value : null),
  officialUrl: page.officialUrl,
});

export async function loader({ request, params }: Route.LoaderArgs) {
  const slug = readSlug(params.slug);
  const { dehydrated } = await loadOnServer(request, build(slug));
  const saved = dehydrated?.queries.find(({ queryKey }) => queryKey[0] === keys.app(slug)[0]);
  const page = (saved?.state.data as { data: AppPage }).data;
  const origin = env.siteOrigin || new URL(request.url).origin;
  return { dehydrated, slug, preview: preview(page), url: `${origin}/apps/${slug}` };
}

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  const slug = readSlug(params.slug);
  const loaded = await loadInBrowser(build(slug));
  // Not there yet when the service is slow. The slug stands in for the name.
  const page = browserQueryClient().getQueryData<ApiResult<AppPage>>(keys.app(slug))?.data;
  return { ...loaded, slug, preview: page ? preview(page) : null, url: null };
}

export function meta({ loaderData }: Route.MetaArgs) {
  const shown = loaderData?.preview;
  if (!shown) return [{ title: `${loaderData?.slug ?? ''} · ${appConfig.name}` }];
  const { name, description, officialUrl } = shown;
  const url = loaderData.url;
  return [
    { title: `${name} · ${appConfig.name}` },
    { name: 'description', content: description },
    ...(url
      ? [
          { tagName: 'link', rel: 'canonical', href: url },
          { property: 'og:title', content: name },
          { property: 'og:description', content: description },
          { property: 'og:url', content: url },
          {
            // A data block, not a script that runs, so the content policy does not stop it.
            'script:ld+json': {
              '@context': 'https://schema.org',
              '@type': 'SoftwareApplication',
              name,
              description,
              url,
              sameAs: officialUrl,
            },
          },
        ]
      : []),
  ];
}

export default function AppRoute({ loaderData }: Route.ComponentProps) {
  return (
    <Suspense fallback={<AppSkeleton />}>
      <AppPageView key={loaderData.slug} slug={loaderData.slug} />
    </Suspense>
  );
}

export function ErrorBoundary() {
  return <RouteError copy={{ missing: messages.missing }} />;
}
