import { Suspense } from 'react';
import { type GetApi, queries } from '~/api/queries';
import { messages as appMessages } from '~/app/messages';
import { RouteError } from '~/app/RouteError';
import { loadInBrowser } from '~/app/route-data';
import { loadOnServer } from '~/app/route-data.server';
import { appConfig } from '~/app.config';
import { Bone, Skeleton } from '~/components/Skeleton';
import { InvitePage } from '~/features/invite/InvitePage';
import { messages } from '~/features/invite/messages';
import type { Route } from './+types/invite';

const build = (api: GetApi) => [queries.invite(api)];

export const loader = ({ request }: Route.LoaderArgs) => loadOnServer(request, build);
export const clientLoader = () => loadInBrowser(build);
export const meta = () => [{ title: `${messages.title} · ${appConfig.name}` }];

export default function InviteRoute() {
  return (
    <Suspense
      fallback={
        <Skeleton label={appMessages.loading}>
          <Bone size="title" length="half" />
          <Bone />
          <Bone size="unit" />
          <Bone size="unit" />
        </Skeleton>
      }
    >
      <InvitePage />
    </Suspense>
  );
}

export function ErrorBoundary() {
  return <RouteError />;
}
