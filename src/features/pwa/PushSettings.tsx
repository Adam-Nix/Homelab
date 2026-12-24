import { useEffect, useState } from 'react';
import { useSite } from '~/app/site';
import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import styles from './PushSettings.module.css';
import { needsInstallForPush } from './install-store';
import { messages } from './messages';
import { NoWorkerError, type PushState, currentState, turnOff, turnOn } from './push-subscription';

const text = messages.push;

function usePush() {
  const [state, setState] = useState<PushState>('checking');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const read = needsInstallForPush() ? Promise.resolve<PushState>('install-first') : currentState();
    read.then(setState, () => setState('unsupported'));
  }, []);

  const run = (change: () => Promise<PushState>, failure: string) => {
    setBusy(true);
    setNote(null);
    change()
      .then((next) => {
        setState(next);
        // The browser's own question was closed without an answer.
        if (change === turnOn && next === 'off') setNote(text.dismissed);
      })
      .catch((error: unknown) => setNote(error instanceof NoWorkerError ? text.noWorker : failure))
      .finally(() => setBusy(false));
  };

  return {
    state,
    busy,
    note,
    enable: () => run(turnOn, text.failed),
    disable: () => run(turnOff, text.offFailed),
  };
}

const explanations = {
  unsupported: text.unsupported,
  'install-first': text.install,
  denied: text.denied,
} as const;

/** For the settings page. The browser is only asked for permission after a tap. */
export function PushSettings() {
  const { state, busy, note, enable, disable } = usePush();
  const { mock } = useSite();

  return (
    <div className={styles.push}>
      <h3>{text.title}</h3>
      <p>{text.why}</p>
      {(state === 'unsupported' || state === 'install-first' || state === 'denied') && (
        <Hint tone="warning">{explanations[state]}</Hint>
      )}
      {state === 'on' && <p role="status">{text.isOn}</p>}
      {state === 'off' && (
        <Button busy={busy} onClick={enable} data-needs-script>
          {text.on}
        </Button>
      )}
      {state === 'on' && (
        <Button busy={busy} onClick={disable}>
          {text.off}
        </Button>
      )}
      <div role="status">{note && <Hint tone="warning">{note}</Hint>}</div>
      {mock && (state === 'off' || state === 'on') && <Hint>{text.practice}</Hint>}
    </div>
  );
}
