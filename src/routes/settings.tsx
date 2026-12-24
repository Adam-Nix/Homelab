import { Suspense, useState } from 'react';
import { type GetApi, queries } from '~/api/queries';
import { messages as appMessages } from '~/app/messages';
import { RouteError } from '~/app/RouteError';
import { loadInBrowser } from '~/app/route-data';
import { loadOnServer } from '~/app/route-data.server';
import { appConfig } from '~/app.config';
import { Bone, Skeleton } from '~/components/Skeleton';
import { Goodbye } from '~/features/settings/Goodbye';
import { SettingsPage } from '~/features/settings/SettingsPage';
import { messages } from '~/features/settings/messages';
import type { Route } from './+types/settings';

const build = (api: GetApi) => [queries.settings(api), queries.hidden(api), queries.myRack(api)];

export const loader = ({ request }: Route.LoaderArgs) => loadOnServer(request, build);
export const clientLoader = () => loadInBrowser(build);
export const meta = () => [{ title: `${messages.title} · ${appConfig.name}` }];

export default function SettingsRoute() {
  // Held here, above the settings: once the account has gone there is nothing left to load.
  const [deleted, setDeleted] = useState(false);
  if (deleted) return <Goodbye />;
  return (
    <Suspense
      fallback={
        <Skeleton label={appMessages.loading}>
          <Bone size="title" length="half" />
          <Bone size="unit" />
          <Bone size="unit" />
          <Bone size="unit" />
        </Skeleton>
      }
    >
      <SettingsPage onDeleted={() => setDeleted(true)} />
    </Suspense>
  );
}

export function ErrorBoundary() {
  return <RouteError />;
}
