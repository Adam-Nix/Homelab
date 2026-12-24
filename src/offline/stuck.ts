import { dependents } from './ids';
import { messages } from './messages';
import type { AccountRecord } from './queue';
import type { Refusal } from './rack-edit';

/** Failing this often is not a passing fault, so the person is offered a way out. */
const tries = 3;

/** The oldest waiting edit, once the service has failed on it often enough. */
export function stuckChange({ server, edits }: AccountRecord): Refusal | null {
  const [head, ...later] = edits;
  if (!server || !head || (head.failures ?? 0) < tries) return null;
  const alsoDropped = dependents(head, later).map(({ key, edit }) => ({ key, edit }));
  const message = messages.stuck(head.edit, server.rack, alsoDropped.length);
  return {
    key: head.key,
    edit: head.edit,
    alsoDropped,
    message,
    problem: { type: '/problems/unavailable', title: message, status: 500 },
  };
}
