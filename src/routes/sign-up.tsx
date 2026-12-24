import { RouteError } from '~/app/RouteError';
import { appConfig } from '~/app.config';
import { SignUpPage } from '~/features/auth/SignUpPage';
import { messages } from '~/features/auth/messages';

export const meta = () => [
  { title: `${messages.signUp.title} · ${appConfig.name}` },
  { name: 'robots', content: 'noindex' },
];

export default function SignUpRoute() {
  return <SignUpPage />;
}

export function ErrorBoundary() {
  return <RouteError />;
}
