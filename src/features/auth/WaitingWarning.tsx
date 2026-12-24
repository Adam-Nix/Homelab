import { useEffect } from 'react';
import { Hint } from '~/components/Notice';
import { useWaiting } from './use-waiting';
import { linkMessages } from './link-messages';
import { messages } from './messages';

interface WaitingWarningProps {
  /** True where whatever happens next is another account than the one with changes. */
  newAccount: boolean;
  /** Called once it is on the page, or once there turns out to be nothing to say. */
  onShown: () => void;
}

/** What signing in here would cost the changes this device has not sent. */
export default function WaitingWarning({ newAccount, onShown }: WaitingWarningProps) {
  const count = useWaiting();
  useEffect(() => {
    if (count !== null) onShown();
  }, [count, onShown]);
  if (!count) return null;
  if (count === 'unknown') return <Hint tone="warning">{messages.maybeWaiting}</Hint>;
  return <Hint tone="warning">{linkMessages[newAccount ? 'waitingNewAccount' : 'waiting'](count)}</Hint>;
}
