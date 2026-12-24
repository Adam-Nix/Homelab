import { RouteError } from '~/app/RouteError';
import { appConfig } from '~/app.config';
import { OfflinePage } from '~/features/pwa/OfflinePage';
import { messages } from '~/features/pwa/messages';

export function meta() {
  return [{ title: `${messages.offline.title} · ${appConfig.name}` }, { name: 'robots', content: 'noindex' }];
}

export default function OfflineRoute() {
  return <OfflinePage />;
}

export function ErrorBoundary() {
  return <RouteError />;
}
