import { RouteError } from '~/app/RouteError';
import { appConfig } from '~/app.config';
import { ChangelogPage } from '~/features/pages/ChangelogPage';
import type { Route } from './+types/changelog';

export const meta: Route.MetaFunction = () => [{ title: `Changelog · ${appConfig.name}` }];

export default function ChangelogRoute() {
  return <ChangelogPage />;
}

export function ErrorBoundary() {
  return <RouteError />;
}
