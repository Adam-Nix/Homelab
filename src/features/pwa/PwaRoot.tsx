import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { useSession } from '~/app/session';
import { watchInstall } from './install-store';
import { askToCheckAccount, keepThisPage, register } from './registration';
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
  useEffect(() => {
    if (import.meta.env.PROD) void askToCheckAccount();
  }, [handle]);

  const { pathname } = useLocation();
  useEffect(() => {
    if (import.meta.env.PROD) keepThisPage();
  }, [pathname]);

  return (
    <>
      <UpdateNotice />
      <SavedPageNotice />
    </>
  );
}
