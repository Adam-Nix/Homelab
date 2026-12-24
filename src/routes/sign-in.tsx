import { RouteError } from '~/app/RouteError';
import { appConfig } from '~/app.config';
import { SignInPage } from '~/features/auth/SignInPage';
import { signInMessages } from '~/features/auth/sign-in-messages';

export const meta = () => [
  { title: `${signInMessages.title} · ${appConfig.name}` },
  { name: 'robots', content: 'noindex' },
];

export default function SignInRoute() {
  return <SignInPage />;
}

export function ErrorBoundary() {
  return <RouteError />;
}
