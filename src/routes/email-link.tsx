import { RouteError } from '~/app/RouteError';
import { appConfig } from '~/app.config';
import { EmailLinkPage } from '~/features/auth/EmailLinkPage';
import { linkMessages } from '~/features/auth/link-messages';

export const meta = () => [
  { title: `${linkMessages.title} · ${appConfig.name}` },
  { name: 'robots', content: 'noindex' },
];

export default function EmailLinkRoute() {
  return <EmailLinkPage />;
}

export function ErrorBoundary() {
  return <RouteError />;
}
