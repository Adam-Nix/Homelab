/**
 * What to show when the service's privacy guard stops a save. Kept in one place
 * so the shared privacy check can take its place.
 */
import { ApiError, problemTypes } from '~/api/errors';
import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import styles from './privacy.module.css';

const isProblem = (error: unknown, type: string) => error instanceof ApiError && error.problem.type === type;

export const looksPrivate = (error: unknown) => isProblem(error, problemTypes.looksPrivate);
export const looksSecret = (error: unknown) => isProblem(error, problemTypes.looksSecret);

export const secretMessage = 'This looks like a key or a password, so it wasn’t saved. Take it out.';

export function PrivacyWarning({ onAccept, busy }: { onAccept: () => void; busy: boolean }) {
  return (
    <div className={styles.warning} role="alert">
      <Hint tone="warning">
        This may give away something private, such as an address, a domain or a port. Change it, or save it as
        it is.
      </Hint>
      <Button busy={busy} onClick={onAccept}>
        Save it as it is
      </Button>
    </div>
  );
}
