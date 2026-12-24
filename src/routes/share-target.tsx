import { Suspense } from 'react';
import { type GetApi, queries } from '~/api/queries';
import { RouteError } from '~/app/RouteError';
import { loadInBrowser } from '~/app/route-data';
import { loadOnServer } from '~/app/route-data.server';
import { appConfig } from '~/app.config';
import { SharePage } from '~/features/compose-import/SharePage';
import { messages } from '~/features/compose-import/messages';
import { EditorSkeleton } from '~/features/my-rack/EditorSkeleton';
import { useMyRack } from '~/offline/use-my-rack';
import type { Route } from './+types/share-target';

const build = (api: GetApi) => [queries.myRack(api)];

export const loader = ({ request }: Route.LoaderArgs) => loadOnServer(request, build);
export const clientLoader = () => loadInBrowser(build);
export const meta = () => [{ title: `${messages.title} · ${appConfig.name}` }];

function Screen() {
  return <SharePage state={useMyRack()} />;
}

export default function ShareTargetRoute() {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <Screen />
    </Suspense>
  );
}

export function ErrorBoundary() {
  return <RouteError copy={{ signedOut: messages.signedOut }} />;
}
