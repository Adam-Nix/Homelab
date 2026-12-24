import { Suspense } from 'react';
import { type GetApi, queries } from '~/api/queries';
import { RouteError } from '~/app/RouteError';
import { loadInBrowser } from '~/app/route-data';
import { loadOnServer } from '~/app/route-data.server';
import { appConfig } from '~/app.config';
import { RoundupPage } from '~/features/roundup/RoundupPage';
import { RoundupSkeleton } from '~/features/roundup/RoundupSkeleton';
import { messages } from '~/features/roundup/messages';
import type { Route } from './+types/roundup';

const build = (api: GetApi) => [
  queries.roundup(api),
  queries.following(api),
  queries.myRack(api),
  queries.hidden(api),
];

export async function loader({ request }: Route.LoaderArgs) {
  return loadOnServer(request, build);
}

export async function clientLoader() {
  return loadInBrowser(build);
}

export function meta() {
  return [{ title: `${messages.title} · ${appConfig.name}` }];
}

export default function RoundupRoute() {
  return (
    <Suspense fallback={<RoundupSkeleton />}>
      <RoundupPage />
    </Suspense>
  );
}

export function ErrorBoundary() {
  return <RouteError />;
}
