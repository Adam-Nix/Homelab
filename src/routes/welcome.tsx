import { Suspense } from 'react';
import type { ShouldRevalidateFunctionArgs } from 'react-router';
import { type GetApi, queries } from '~/api/queries';
import { RouteError } from '~/app/RouteError';
import { loadInBrowser } from '~/app/route-data';
import { loadOnServer } from '~/app/route-data.server';
import { appConfig } from '~/app.config';
import { WelcomePage } from '~/features/welcome/WelcomePage';
import { WelcomeSkeleton } from '~/features/welcome/WelcomeSkeleton';
import { messages } from '~/features/welcome/messages';
import type { Route } from './+types/welcome';

const build = (api: GetApi) => [queries.myRack(api)];

export const loader = ({ request }: Route.LoaderArgs) => loadOnServer(request, build);
export const clientLoader = () => loadInBrowser(build);
/** Moving between steps only changes the address. */
export const shouldRevalidate = ({
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) => (currentUrl.search === nextUrl.search ? defaultShouldRevalidate : false);
export const meta = ({ location }: Route.MetaArgs) => {
  const step = messages.steps[Number(new URLSearchParams(location.search).get('step') ?? 1) - 1];
  return [{ title: [step ?? messages.steps[0], messages.title, appConfig.name].join(' · ') }];
};

export default function WelcomeRoute() {
  return (
    <Suspense fallback={<WelcomeSkeleton />}>
      <WelcomePage />
    </Suspense>
  );
}

export function ErrorBoundary() {
  return <RouteError />;
}
