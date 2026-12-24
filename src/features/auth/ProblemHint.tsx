import { Hint } from '~/components/Notice';
import { describeError } from './describe-error';
import { isSignedOut, SignedOutHint } from './SignedOutHint';

/** Why a change was not made. A session that has ended comes with the way back in. */
export function ProblemHint({ error }: { error: unknown }) {
  return isSignedOut(error) ? (
    <SignedOutHint error={error} />
  ) : (
    <Hint tone="error">{describeError(error)}</Hint>
  );
}
