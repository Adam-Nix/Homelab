import { useEffect, useRef, useState } from 'react';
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
  const [turnedOff, setTurnedOff] = useState(false);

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
        setTurnedOff(change === turnOff);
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
    turnedOff,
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
  const { state, busy, note, turnedOff, enable, disable } = usePush();
  const { mock } = useSite();
  const status = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  const usable = state === 'off' || state === 'on';

  // Refusing the browser's question takes the button away, so focus goes to the reason.
  useEffect(() => {
    if (state === 'denied' && pressed.current) status.current?.focus();
  }, [state]);

  return (
    <div className={styles.push}>
      <h3>{text.title}</h3>
      <p>{text.why}</p>
      {usable && (
        // One button throughout, so that focus stays on it.
        <Button
          busy={busy}
          onClick={() => {
            pressed.current = true;
            if (state === 'on') disable();
            else enable();
          }}
          data-needs-script
        >
          {state === 'on' ? text.off : text.on}
        </Button>
      )}
      <div role="status" tabIndex={-1} ref={status}>
        {(state === 'unsupported' || state === 'install-first' || state === 'denied') && (
          <Hint tone="warning">{explanations[state]}</Hint>
        )}
        {state === 'on' && <p>{text.isOn}</p>}
        {state === 'off' && turnedOff && <p>{text.isOff}</p>}
        {note && <Hint tone="warning">{note}</Hint>}
      </div>
      {mock && usable && <Hint>{text.practice}</Hint>}
    </div>
  );
}
