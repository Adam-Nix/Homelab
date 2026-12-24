import { Link, useLocation } from 'react-router';
import { ApiError } from '~/api/errors';
import { messages as appMessages } from '~/app/messages';
import { signInPath } from '~/app/session';
import { Hint } from '~/components/Notice';
import { signedOutMessage } from './signed-out-messages';

/** The session has ended, so "try again" alone would be no help. */
export const isSignedOut = (error: unknown) => error instanceof ApiError && error.status === 401;

/** A session that has ended comes with the way back in, which a passing message cannot hold. */
export function SignedOutHint({ error }: { error: unknown }) {
  const { pathname, search } = useLocation();
  if (!isSignedOut(error)) return null;
  return (
    <div role="alert">
      <Hint tone="error">
        {signedOutMessage}{' '}
        {/* A fresh page, so that it asks the service who is here and does not go by what was true before. */}
        <Link reloadDocument to={signInPath(pathname + search)}>
          {appMessages.nav.signIn}
        </Link>
      </Hint>
    </div>
  );
}
