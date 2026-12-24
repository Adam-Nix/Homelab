import { QueryClientContext } from '@tanstack/react-query';
import { useContext, useSyncExternalStore } from 'react';
import type { ApiResult } from '~/api/client';
import type { MyRack } from '~/api/contract/racks';
import { keys } from '~/api/queries';
import { accountStore } from '~/offline/store';

const nothing = () => () => undefined;
const none = () => null;

/**
 * A change to who can see the rack that the service does not have yet, or null.
 * Read from the store itself, so that every screen with the note is right without
 * passing this down.
 */
export function useUnsentVisibility() {
  const client = useContext(QueryClientContext);
  const handle = client?.getQueryData<ApiResult<MyRack>>(keys.myRack)?.data.owner.handle;
  // Nothing on this device is read while the server draws the page.
  const store = client && handle && typeof document !== 'undefined' ? accountStore(handle, client) : null;
  const snapshot = useSyncExternalStore(store?.subscribe ?? nothing, store?.snapshot ?? none, none);
  const unsent = snapshot?.record.edits.some(
    ({ edit }) => edit.kind === 'rack' && edit.input.visibility !== undefined,
  );
  if (!snapshot || !unsent) return null;
  return {
    /** What others still see. */
    was: snapshot.record.server?.rack.visibility,
    signInNeeded: snapshot.signInNeeded,
    kept: snapshot.durable,
  };
}
