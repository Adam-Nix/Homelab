import { Suspense } from 'react';
import { type GetApi, lists } from '~/api/queries';
import { RouteError } from '~/app/RouteError';
import { loadInBrowser } from '~/app/route-data';
import { loadOnServer } from '~/app/route-data.server';
import { appConfig } from '~/app.config';
import { NotificationsPage } from '~/features/notifications/NotificationsPage';
import { NotificationsSkeleton } from '~/features/notifications/NotificationsSkeleton';
import { messages } from '~/features/notifications/messages';
import type { Route } from './+types/notifications';

const build = (api: GetApi) => [lists.notifications(api)];

export async function loader({ request }: Route.LoaderArgs) {
  return loadOnServer(request, build);
}

export async function clientLoader() {
  return loadInBrowser(build);
}

export function meta() {
  return [{ title: `${messages.title} · ${appConfig.name}` }];
}

export default function NotificationsRoute() {
  return (
    <Suspense fallback={<NotificationsSkeleton />}>
      <NotificationsPage />
    </Suspense>
  );
}

export function ErrorBoundary() {
  return <RouteError />;
}
