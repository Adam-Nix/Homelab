/**
 * What was stored may come from another version of the app, or be damaged. It
 * is read through these, and whatever does not fit is dropped.
 */
import * as z from 'zod/mini';
import { MyRack, RackItem, StoppedItem } from '~/api/contract/racks';
import { Problem } from '~/api/contract/primitives';
import { messages } from './messages';
import type { AccountRecord, QueuedEdit } from './queue';
import type { RackEdit, Refusal } from './rack-edit';

const text = z.string();
// Only the shape needed to apply an edit safely. Lengths and the like are the service's to refuse.
const app = z.looseObject({ id: text, slug: z.nullable(text), name: text, category: text });
const input = z.looseObject({
  appId: z.optional(text),
  note: z.optional(text),
  custom: z.optional(z.looseObject({ name: text, category: text })),
});
const itemEdit = { itemId: text };
const stoppedEdit = { stoppedId: text };

const Edit = z.discriminatedUnion('kind', [
  z.looseObject({ kind: z.literal('add'), input, app }),
  z.looseObject({ kind: z.literal('import'), items: z.array(z.looseObject({ input, app })) }),
  z.looseObject({ kind: z.literal('note'), ...itemEdit, note: text }),
  z.looseObject({ kind: z.literal('remove'), ...itemEdit }),
  z.looseObject({ kind: z.literal('restore'), ...stoppedEdit }),
  z.looseObject({
    kind: z.literal('reason'),
    ...stoppedEdit,
    input: z.looseObject({ reason: z.nullable(text), note: z.optional(text) }),
  }),
  z.looseObject({ kind: z.literal('forget'), ...stoppedEdit }),
  z.looseObject({ kind: z.literal('reorder'), itemIds: z.array(text) }),
  z.looseObject({
    kind: z.literal('place'),
    places: z.array(z.object({ itemId: text, hostId: z.nullable(text) })),
  }),
  z.looseObject({
    kind: z.literal('rack'),
    input: z.looseObject({ hardware: z.optional(z.array(z.looseObject({ kind: text }))) }),
  }),
]);

const Entry = z.object({
  handle: text,
  key: text,
  edit: Edit,
  etag: text,
  createdAt: z.iso.datetime(),
  attempted: z.optional(z.boolean()),
  failures: z.optional(z.int()),
  chosen: z.optional(z.boolean()),
});

const Stopped = z.extend(StoppedItem, {
  was: z.optional(z.object({ item: RackItem, index: z.int() })),
});
const Server = z.object({
  rack: z.extend(MyRack, { stopped: z.array(Stopped), hidden: z._default(z.boolean(), false) }),
  etag: text,
  stripped: z.optional(z.boolean()),
  bare: z.optional(z.array(text)),
});

const Refused = z.object({
  key: text,
  message: text,
  problem: Problem,
  edit: z.optional(Edit),
  alsoDropped: z.optional(z.array(z.object({ key: text, edit: Edit }))),
});

const Kept = z.object({
  server: z.catch(z.nullable(Server), null),
  edits: z.catch(z.array(z.unknown()), []),
  aliases: z.catch(z.record(text, text), {}),
  refused: z.catch(z.array(z.unknown()), []),
  lease: z.catch(z.nullable(z.object({ by: text, until: z.number() })), null),
  notBefore: z.catch(z.number(), 0),
});

const unreadable = (key: string): Refusal => ({
  key,
  message: messages.unreadable,
  problem: { type: '/problems/unreadable', title: messages.unreadable, status: 422 },
});

const keyOf = (value: unknown, fallback: string) => {
  const found = z.object({ key: text }).safeParse(value);
  return found.success ? found.data.key : fallback;
};

/** A stored record made safe to use. Waiting edits that cannot be used are reported. */
export function readRecord(handle: string, stored: unknown): AccountRecord | null {
  const parsed = Kept.safeParse(stored);
  if (!parsed.success) return null;
  const { server, edits, refused, ...rest } = parsed.data;
  const lost: Refusal[] = [];
  const usable = edits.flatMap((one, index): QueuedEdit[] => {
    const entry = Entry.safeParse(one);
    // Without the copy it was made on, an edit cannot be sent safely.
    if (entry.success && server && entry.data.handle === handle) {
      // The schema checks what applying an edit relies on; the rest of the type is as written.
      return [entry.data as QueuedEdit];
    }
    const failed = unreadable(keyOf(one, `unreadable-${index}`));
    lost.push(entry.success ? { ...failed, edit: entry.data.edit as RackEdit } : failed);
    return [];
  });
  const earlier = refused.flatMap((one) => {
    const found = Refused.safeParse(one);
    return found.success ? [found.data as Refusal] : [];
  });
  return { handle, server, edits: usable, refused: [...earlier, ...lost], ...rest };
}
