import { RouteError } from '~/app/RouteError';
import { appConfig } from '~/app.config';
import { EmailLinkPage } from '~/features/auth/EmailLinkPage';
import { messages } from '~/features/auth/messages';

export const meta = () => [
  { title: `${messages.link.title} · ${appConfig.name}` },
  { name: 'robots', content: 'noindex' },
];

export default function EmailLinkRoute() {
  return <EmailLinkPage />;
}

export function ErrorBoundary() {
  return <RouteError />;
}
