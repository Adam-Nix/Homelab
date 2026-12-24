import { RouteError } from '~/app/RouteError';
import { appConfig } from '~/app.config';
import { TextPage } from '~/features/pages/TextPage';
import { privacy } from '~/features/pages/content';
import type { Route } from './+types/privacy';

export const meta: Route.MetaFunction = () => [{ title: `Privacy · ${appConfig.name}` }];

export default function PrivacyRoute() {
  return <TextPage page={privacy} />;
}

export function ErrorBoundary() {
  return <RouteError />;
}
