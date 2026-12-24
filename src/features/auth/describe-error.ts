import { ApiError, OfflineError, problemTypes } from '~/api/errors';
import { messages as appMessages } from '~/app/messages';

/** What went wrong and what to do, in words, for a change that was not made. */
export function describeError(error: unknown): string {
  if (error instanceof OfflineError) return 'You’re offline. Check your connection, then try again.';
  if (error instanceof ApiError) {
    if (error.status === 429) return 'Too many tries at once. Wait a minute, then try again.';
    if (error.status === 401) return appMessages.signedOut;
    if (error.problem.type === problemTypes.validation && error.problem.errors?.[0]) {
      return error.problem.errors[0].message.replace(/ Please /, ' ').replace(/please /i, '');
    }
  }
  return 'That didn’t work on our side. Nothing was lost, so try again.';
}

export const isTaken = (error: unknown) =>
  error instanceof ApiError && error.problem.type === problemTypes.taken;
