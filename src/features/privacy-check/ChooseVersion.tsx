import { Link } from 'react-router';
import { Hint } from '~/components/Notice';

/** For pages other than My rack, where the question between two versions is asked. */
export function ChooseVersion() {
  return (
    <div role="alert">
      <Hint tone="warning">
        Not sent, because your rack was also changed on another device.{' '}
        <Link to="/my-rack">Choose which version to keep</Link>
      </Hint>
    </div>
  );
}
