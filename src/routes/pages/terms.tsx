import { RouteError } from '~/app/RouteError';
import { appConfig } from '~/app.config';
import { TextPage } from '~/features/pages/TextPage';
import { terms } from '~/features/pages/content';
import type { Route } from './+types/terms';

export const meta: Route.MetaFunction = () => [{ title: `Terms · ${appConfig.name}` }];

export default function TermsRoute() {
  return <TextPage page={terms} />;
}

export function ErrorBoundary() {
  return <RouteError />;
}
