import { RouteError } from '~/app/RouteError';
import { appConfig } from '~/app.config';
import { HelpPage } from '~/features/pages/HelpPage';
import type { Route } from './+types/help';

export const meta: Route.MetaFunction = () => [{ title: `Help · ${appConfig.name}` }];

export default function HelpRoute() {
  return <HelpPage />;
}

export function ErrorBoundary() {
  return <RouteError />;
}
