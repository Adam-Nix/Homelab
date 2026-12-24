import { RouteError } from '~/app/RouteError';
import { appConfig } from '~/app.config';
import { SignInPage } from '~/features/auth/SignInPage';
import { messages } from '~/features/auth/messages';

export const meta = () => [
  { title: `${messages.signIn.title} · ${appConfig.name}` },
  { name: 'robots', content: 'noindex' },
];

export default function SignInRoute() {
  return <SignInPage />;
}

export function ErrorBoundary() {
  return <RouteError />;
}
