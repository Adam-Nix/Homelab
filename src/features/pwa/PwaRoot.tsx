import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { useSession } from '~/app/session';
import { watchInstall } from './install-store';
import { register, tellWorker } from './registration';
import { SavedPageNotice } from './SavedPageNotice';
import { watchTyping } from './typing';
import { UpdateNotice } from './UpdateNotice';

/** Everything the installable app needs on every page. Mounted once, at the top of the main part. */
export function PwaRoot() {
  const handle = useSession().person?.handle ?? null;

  useEffect(() => watchTyping(), []);
  useEffect(() => {
    watchInstall();
    // A worker in development would serve stale files while you edit them.
    if (import.meta.env.PROD) void register();
  }, []);
  // The worker asks the service itself who is signed in, so a stale page cannot mislead it.
  useEffect(() => {
    if (import.meta.env.PROD) void tellWorker({ type: 'check-account' });
  }, [handle]);

  const { pathname } = useLocation();
  // So that the page shown opens with no connection too. The worker waits for a quiet moment.
  useEffect(() => {
    if (import.meta.env.PROD) void tellWorker({ type: 'keep-page', path: pathname + location.search });
  }, [pathname]);

  return (
    <>
      <UpdateNotice />
      <SavedPageNotice />
    </>
  );
}
