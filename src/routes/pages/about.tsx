import { RouteError } from '~/app/RouteError';
import { appConfig } from '~/app.config';
import { TextPage } from '~/features/pages/TextPage';
import { about } from '~/features/pages/content';
import type { Route } from './+types/about';

export const meta: Route.MetaFunction = () => [{ title: `About · ${appConfig.name}` }];

export default function AboutRoute() {
  return <TextPage page={about} />;
}

export function ErrorBoundary() {
  return <RouteError />;
}
