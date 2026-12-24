import { Suspense } from 'react';
import { type GetApi, lists } from '~/api/queries';
import { RouteError } from '~/app/RouteError';
import { loadInBrowser } from '~/app/route-data';
import { loadOnServer } from '~/app/route-data.server';
import { appConfig } from '~/app.config';
import { ModerationPage } from '~/features/moderation/ModerationPage';
import { ModerationSkeleton } from '~/features/moderation/ModerationSkeleton';
import { messages } from '~/features/moderation/messages';
import type { Route } from './+types/moderation';

const build = (api: GetApi) => [lists.reports(api)];

export async function loader({ request }: Route.LoaderArgs) {
  return loadOnServer(request, build);
}

export async function clientLoader() {
  return loadInBrowser(build);
}

export function meta() {
  return [{ title: `${messages.title} · ${appConfig.name}` }];
}

export default function ModerationRoute() {
  return (
    <Suspense fallback={<ModerationSkeleton />}>
      <ModerationPage />
    </Suspense>
  );
}

export function ErrorBoundary() {
  return <RouteError copy={{ refused: messages.refused }} />;
}
