import type { MyRack } from '~/api/contract/racks';
import type { ServerCopy } from './queue';

/**
 * A copy kept after the session ended has had words taken out. They are filled
 * in again from the service's copy, so that nothing blank is shown, compared or
 * sent as if it were what the person wrote. Ids the service no longer has stay
 * listed as `bare`: their words are not known here.
 */
export function whole(kept: ServerCopy, live: MyRack): ServerCopy {
  if (!kept.stripped || live.owner.handle !== kept.rack.owner.handle) return kept;
  const bare = new Set(kept.bare);
  const items = kept.rack.items.map((item) => {
    const found = bare.has(item.id) && live.items.find((one) => one.id === item.id);
    if (!found) return item;
    bare.delete(item.id);
    return { ...item, note: found.note, creditedTo: found.creditedTo };
  });
  const stopped = kept.rack.stopped.map((entry) => {
    const found = bare.has(entry.id) && live.stopped.find((one) => one.id === entry.id);
    if (!found) return entry;
    bare.delete(entry.id);
    return { ...entry, reason: found.reason, note: found.note, movedTo: found.movedTo };
  });
  const { owner, linkKey, followers, changes, viewer, hidden } = live;
  const rack = { ...kept.rack, owner, linkKey, followers, changes, viewer, hidden, items, stopped };
  return { rack, etag: kept.etag, bare: [...bare] };
}
