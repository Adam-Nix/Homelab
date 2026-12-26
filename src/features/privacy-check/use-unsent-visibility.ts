import { QueryClientContext } from '@tanstack/react-query';
import { useContext, useEffect, useState, useSyncExternalStore } from 'react';
import type { ApiResult } from '~/api/client';
import type { MyRack } from '~/api/contract/racks';
import { keys } from '~/api/queries';
import { accountStore } from '~/offline/store';

const nothing = () => () => undefined;
const none = () => null;
const patience = 1000;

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
  const key = snapshot?.record.edits.findLast(
    ({ edit }) => edit.kind === 'rack' && edit.input.visibility !== undefined,
  )?.key;
  const [slow, setSlow] = useState<string>();
  useEffect(() => {
    if (!key) return;
    const timer = setTimeout(() => setSlow(key), patience);
    return () => clearTimeout(timer);
  }, [key]);
  if (!snapshot || !key) return null;
  return {
    /**
     * Whether to say so yet. A change on its way is not worth a mention until a
     * try has ended or a moment has passed. Claim nothing either way before then.
     */
    told: slow === key || snapshot.tried.includes(key),
    /** What others still see. */
    was: snapshot.record.server?.rack.visibility,
    /** It was not sent because the rack also changed elsewhere, and the person has to choose. */
    conflict: snapshot.conflict !== null,
    signInNeeded: snapshot.signInNeeded,
    kept: snapshot.durable && snapshot.unwritten.length === 0,
  };
}
