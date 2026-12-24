import type { EditOutcome } from '~/offline/rack-edit';
import { messages } from './messages';

/** What to announce once a change is made: never that it is saved while it only waits. */
export function saveWords({ status, kept }: EditOutcome, saved: string) {
  if (status === 'saved') return saved;
  return kept === false ? messages.note.unkept : messages.note.waiting;
}
