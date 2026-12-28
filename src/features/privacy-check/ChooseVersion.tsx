import { Link } from 'react-router';
import { Hint } from '~/components/Notice';

/**
 * For pages other than My rack, where the question between two versions is asked.
 * `onFollow` is for a dialog, which has to close when it is opened over My rack itself.
 */
export function ChooseVersion({ onFollow }: { onFollow?: () => void }) {
  return (
    <div role="alert">
      <Hint tone="warning">
        Not sent, because your homelab was also changed on another device.{' '}
        <Link to="/my-homelab" onClick={onFollow}>
          Choose which version to keep
        </Link>
      </Hint>
    </div>
  );
}
