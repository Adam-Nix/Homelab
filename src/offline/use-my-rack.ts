import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { bringClient, browserApi } from '~/api/browser-client';
import * as clientFile from '~/api/http-client';
import { queries } from '~/api/queries';
import { stuckChange } from './stuck';
import type { MyRackState, RackEdit } from './rack-edit';
import { applyQueued, questionId, thisVersion } from './resolve';
import { accountStore, baseFor, serverSnapshot } from './store';
// Asked for by the root once it knows who is here. With this page already, so it cannot be lost.
import './private-data';

bringClient(clientFile);

/** Your rack, and the one way to change it. Suspends until the rack is here. */
export function useMyRack(): MyRackState {
  const client = useQueryClient();
  const { data: result } = useSuspenseQuery(queries.myRack(browserApi));
  const handle = result.data.owner.handle;
  // Nothing on this device is read while the server draws the page.
  const [empty] = useState(() => serverSnapshot(handle));
  const store = typeof document === 'undefined' ? null : accountStore(handle, client);
  const snapshot = useSyncExternalStore(
    store?.subscribe ?? (() => () => undefined),
    store?.snapshot ?? (() => empty),
    () => empty,
  );
  useEffect(() => store?.observe(result), [store, result]);

  const { record, conflict } = snapshot;
  const rack = useMemo(() => applyQueued(baseFor(result, record).rack, record.edits), [result, record]);
  const actions = useMemo(
    () => ({
      edit: (edit: RackEdit) => accountStore(handle, client).submit(edit, result),
      resolveConflict: (keep: 'mine' | 'theirs', shown?: string) =>
        accountStore(handle, client).resolve(keep, shown),
      dismissRefusal: (key: string) => accountStore(handle, client).dismiss(key),
    }),
    [handle, client, result],
  );

  const change = useMemo(() => stuckChange(record), [record]);

  return {
    ...actions,
    stuck: change && { change, discard: () => accountStore(handle, client).discard(change.key) },
    rack,
    savedAt: result.savedAt,
    waiting: record.edits.length,
    syncing: snapshot.syncing,
    conflict: conflict && {
      mine: thisVersion(rack, conflict.rack, record.edits),
      theirs: conflict.rack,
      id: questionId(conflict, record.edits),
    },
    refused: record.refused,
    signInNeeded: snapshot.signInNeeded,
    keptAfterReload: snapshot.durable && snapshot.unwritten.length === 0,
    queued: record.edits.map((one) => one.edit),
  };
}
