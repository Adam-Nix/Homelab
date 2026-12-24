import { RouteError } from '~/app/RouteError';
import { appConfig } from '~/app.config';
import { TextPage } from '~/features/pages/TextPage';
import { accessibility } from '~/features/pages/content';
import type { Route } from './+types/accessibility';

export const meta: Route.MetaFunction = () => [{ title: `Accessibility · ${appConfig.name}` }];

export default function AccessibilityRoute() {
  return <TextPage page={accessibility} />;
}

export function ErrorBoundary() {
  return <RouteError />;
}
