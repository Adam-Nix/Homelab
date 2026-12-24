import type { AccountRecord, QueuedEdit } from './queue';

/** The ids of things whose words the waiting edits read or write. */
const targets = (edits: QueuedEdit[]) =>
  new Set(
    edits.flatMap(({ edit }) => {
      if (edit.kind === 'note' || edit.kind === 'remove') return [edit.itemId];
      if (edit.kind === 'restore' || edit.kind === 'reason' || edit.kind === 'forget')
        return [edit.stoppedId];
      return [];
    }),
  );

/**
 * What is left of an account's record once its session has ended: the waiting
 * edits, and only as much of the rack as sending them safely needs. Every app
 * keeps its place, stopped ones too, so that order and membership can still be
 * compared; `bare` says whose words went.
 */
export function signedOutRecord(record: AccountRecord): AccountRecord {
  const { server, edits } = record;
  if (!server || edits.length === 0) return { ...record, server: null, refused: [] };
  const needed = targets(edits);
  const { rack } = server;
  const bare = new Set(server.bare);
  const items = rack.items.map((item) => {
    if (needed.has(item.id)) return item;
    bare.add(item.id);
    return { ...item, note: '', creditedTo: null };
  });
  const stopped = rack.stopped.map(({ id, app, stoppedAt, ...rest }) => {
    if (needed.has(id)) return { id, app, stoppedAt, ...rest };
    bare.add(id);
    return { id, app, stoppedAt, reason: null, note: '', movedTo: null };
  });
  return {
    ...record,
    refused: [],
    server: {
      ...server,
      stripped: true,
      bare: [...bare],
      rack: {
        ...rack,
        owner: { ...rack.owner, bio: '' },
        linkKey: '',
        followers: 0,
        changes: [],
        items,
        stopped,
        viewer: { ...rack.viewer, wantedAppIds: [], ownAppIds: rack.viewer.ownAppIds },
      },
    },
  };
}
