import { Suspense } from 'react';
import { type GetApi, queries } from '~/api/queries';
import { RouteError } from '~/app/RouteError';
import { loadInBrowser } from '~/app/route-data';
import { loadOnServer } from '~/app/route-data.server';
import { appConfig } from '~/app.config';
import { WantsPage } from '~/features/wants/WantsPage';
import { WantsSkeleton } from '~/features/wants/WantsSkeleton';
import { messages } from '~/features/wants/messages';
import type { Route } from './+types/want-to-try';

const build = (api: GetApi) => [queries.wants(api)];

export async function loader({ request }: Route.LoaderArgs) {
  return loadOnServer(request, build);
}

export async function clientLoader() {
  return loadInBrowser(build);
}

export function meta() {
  return [{ title: `${messages.page.title} · ${appConfig.name}` }];
}

export default function WantsRoute() {
  return (
    <Suspense fallback={<WantsSkeleton />}>
      <WantsPage />
    </Suspense>
  );
}

export function ErrorBoundary() {
  return <RouteError />;
}
