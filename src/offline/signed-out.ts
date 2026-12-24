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
 * keeps its place, so that order and membership can still be compared.
 */
export function signedOutRecord(record: AccountRecord): AccountRecord {
  const { server, edits } = record;
  if (!server || edits.length === 0) return { ...record, server: null, refused: [] };
  const needed = targets(edits);
  const { rack } = server;
  return {
    ...record,
    refused: [],
    server: {
      ...server,
      stripped: true,
      rack: {
        ...rack,
        owner: { ...rack.owner, bio: '' },
        linkKey: '',
        followers: 0,
        changes: [],
        items: rack.items.map((item) =>
          needed.has(item.id) ? item : { ...item, note: '', creditedTo: null },
        ),
        stopped: rack.stopped.filter((one) => needed.has(one.id)),
        viewer: { ...rack.viewer, wantedAppIds: [], ownAppIds: rack.viewer.ownAppIds },
      },
    },
  };
}
