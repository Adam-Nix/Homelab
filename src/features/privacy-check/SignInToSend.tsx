import { Link, useLocation } from 'react-router';
import { messages as appMessages } from '~/app/messages';
import { signInPath } from '~/app/session';
import { messages } from './caution-messages';

/** For a change that waits because the session has ended. */
export function SignInToSend({ kept }: { kept: boolean }) {
  const { pathname, search } = useLocation();
  return (
    <>
      {messages.signInToSend} {/* A fresh page would lose a change this browser could not store. */}
      <Link reloadDocument={kept} to={signInPath(pathname + search)}>
        {appMessages.nav.signIn}
      </Link>
    </>
  );
}
