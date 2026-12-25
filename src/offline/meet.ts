/** What to do when the service's copy of the rack has moved on since an edit was made. */
import { newId } from '~/rules/new-id';
import type { MyRack } from '~/api/contract/racks';
import { applyEdit, idsFor } from './apply-edit';
import { alike, alreadyDone, collides, runningAs } from './compare';
import { keepPlaces, newAliases, renamed, withRealIds } from './ids';
import { applyQueued } from './resolve';
import type { AccountRecord, QueuedEdit, ServerCopy } from './queue';
import type { RackEdit } from './rack-edit';
import { whole } from './whole';

export interface Meeting {
  /** `null` to carry on sending; otherwise the copy to choose against. */
  conflict: ServerCopy | null;
  change: (record: AccountRecord) => AccountRecord;
}

/**
 * An add, or an import, of apps that now run already, with notes of our own:
 * each note goes onto the app if it has none there. `clash` if it has another.
 */
function absorbNotes(reply: MyRack, head: QueuedEdit): QueuedEdit[] | 'clash' | null {
  const { edit } = head;
  if (edit.kind !== 'add' && edit.kind !== 'import') return null;
  const entries = edit.kind === 'add' ? [edit] : edit.items;
  const notes: RackEdit[] = [];
  const rest = entries.filter((entry) => {
    const item = runningAs(reply, entry);
    const note = entry.input.note?.trim() ?? '';
    if (!item) return true;
    if (note === '' || item.note === note) return false;
    notes.push({
      kind: 'note',
      itemId: item.id,
      note,
      acceptPrivacyWarning: entry.input.acceptPrivacyWarning,
    });
    return item.note !== '';
  });
  if (rest.some((entry) => runningAs(reply, entry))) return 'clash';
  // Entries already there need no sending, with or without a note to move across.
  if (rest.length === entries.length) return null;
  const others: RackEdit[] = edit.kind === 'import' && rest.length ? [{ ...edit, items: rest }] : [];
  // A different request from the one first made, so each needs a key of its own.
  return [...others, ...notes].map((one) => ({
    ...head,
    key: newId(),
    edit: one,
    attempted: false,
  }));
}

export function meet(record: AccountRecord, head: QueuedEdit, reply: MyRack, etag: string): Meeting {
  const kept = whole(record.server ?? { rack: reply, etag }, reply);
  const base = kept.rack;
  const theirs: ServerCopy = { rack: keepPlaces(base, reply), etag };
  const rest = record.edits.filter((one) => one.key !== head.key);
  const predicted = applyEdit(base, head.edit, new Date(head.createdAt), idsFor(head.key));
  const aliases = newAliases(predicted, reply);
  const later = rest.map((one) => ({ ...one, edit: renamed(one.edit, aliases) }));
  const merged = { ...record.aliases, ...aliases };

  if (alreadyDone(reply, head.edit, base)) {
    // Our own edit is in the reply. The rest must still be checked against what else is.
    const mine = withRealIds(predicted, aliases);
    // After a choice, anything else that changed since is asked about, never merged.
    const clash = head.chosen
      ? !alike(mine, reply)
      : collides(
          mine,
          reply,
          later.map((one) => one.edit),
        );
    // On a clash the old version stays, so the next try meets it again.
    const server = clash
      ? { ...kept, rack: mine }
      : { ...theirs, rack: keepPlaces(predicted, reply, aliases) };
    return {
      conflict: clash ? theirs : null,
      change: (now) => ({ ...now, server, edits: later, aliases: merged }),
    };
  }

  // A choice was made about the copy shown then, and this is another one.
  if (head.chosen) return { conflict: theirs, change: (now) => ({ ...now, server: kept }) };

  const adopted = absorbNotes(reply, head);
  const checked = adopted && adopted !== 'clash' ? later : record.edits;
  if (
    adopted === 'clash' ||
    collides(
      base,
      reply,
      checked.map((one) => one.edit),
    )
  ) {
    // The copy with its words back is what the question is asked about.
    return { conflict: theirs, change: (now) => ({ ...now, server: kept }) };
  }
  if (!adopted) return { conflict: null, change: (now) => ({ ...now, server: theirs }) };
  // What is still to be added gets new local ids, so later edits must follow them.
  const moved = newAliases(predicted, applyQueued(reply, adopted));
  return {
    conflict: null,
    change: (now) => ({
      ...now,
      server: theirs,
      edits: [...adopted, ...rest.map((one) => ({ ...one, edit: renamed(one.edit, moved) }))],
      aliases: { ...now.aliases, ...moved },
    }),
  };
}
