import { Link, useLocation } from 'react-router';
import { ApiError } from '~/api/errors';
import { messages as appMessages } from '~/app/messages';
import { signInPath } from '~/app/session';
import { Hint } from '~/components/Notice';
import { describeError } from './describe-error';

/** Why a change was not made. A session that has ended comes with the way back in. */
export function ProblemHint({ error }: { error: unknown }) {
  const { pathname, search } = useLocation();
  const signedOut = error instanceof ApiError && error.status === 401;
  return (
    <Hint tone="error">
      {describeError(error)}{' '}
      {signedOut && (
        // A fresh page, so that it asks the service who is here and does not go by what was true before.
        <Link reloadDocument to={signInPath(pathname + search)}>
          {appMessages.nav.signIn}
        </Link>
      )}
    </Hint>
  );
}
