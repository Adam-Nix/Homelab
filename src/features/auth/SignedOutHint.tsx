import { Link, useLocation } from 'react-router';
import { ApiError, OfflineError } from '~/api/errors';
import { messages as appMessages } from '~/app/messages';
import { signInPath } from '~/app/session';
import { Hint } from '~/components/Notice';

/** The session has ended, so "try again" alone would be no help. */
export const isSignedOut = (error: unknown) => error instanceof ApiError && error.status === 401;

/** A change that did not go through: that you are offline, if so, and otherwise the given words. */
export const whyNot = (error: unknown, otherwise: string) =>
  error instanceof OfflineError ? appMessages.offlineChange : otherwise;

/** A session that has ended comes with the way back in, which a passing message cannot hold. */
export function SignedOutHint({ error }: { error: unknown }) {
  const { pathname, search } = useLocation();
  if (!isSignedOut(error)) return null;
  return (
    <div role="alert">
      <Hint tone="error">
        {appMessages.signedOut}{' '}
        {/* A fresh page, so that it asks the service who is here and does not go by what was true before. */}
        <Link reloadDocument to={signInPath(pathname + search)}>
          {appMessages.nav.signIn}
        </Link>
      </Hint>
    </div>
  );
}
