import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { browserApi } from '~/api/browser-client';
import type { ApiResult } from '~/api/client';
import { type MyRack, Visibility } from '~/api/contract/racks';
import { keys } from '~/api/queries';
import { useSite } from '~/app/site';
import { Button } from '~/components/Button';
import { Choice } from '~/components/Field';
import { CopyField } from '~/features/rack/ShareDialog';
import { visibilityNames } from '~/messages/vocabulary';
import type { MyRackState } from '~/offline/rack-edit';
import { rackChangedElsewhere } from '~/offline/rack-changed';
import styles from './panels.module.css';
import { messages } from './messages';
import { useEdit } from './use-edit';

const text = messages.visibility;

export function VisibilityPanel({ state }: { state: MyRackState }) {
  const { visibility } = state.rack;
  const { run } = useEdit(state);
  const [status, setStatus] = useState('');

  const choose = async (next: Visibility) => {
    setStatus('');
    if (await run({ kind: 'rack', input: { visibility: next } }, messages.failed.setting)) {
      setStatus(text.saved);
    }
  };

  return (
    <section className={styles.panel}>
      <h2>{text.title}</h2>
      <Choice
        legend={text.title}
        name="visibility"
        value={visibility}
        options={Visibility.options.map((value) => ({
          value,
          label: visibilityNames[value],
          hint: text.consequences[value],
        }))}
        onChange={(next) => void choose(next)}
      />
      <p role="status" className={styles.status}>
        {status}
      </p>
      {visibility === 'link' && <PrivateLink rack={state.rack} />}
    </section>
  );
}

function PrivateLink({ rack }: { rack: MyRack }) {
  const { origin } = useSite();
  const client = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const start = useRef<HTMLDivElement>(null);

  const close = () => {
    setAsking(false);
    requestAnimationFrame(() => start.current?.querySelector('button')?.focus());
  };

  // Not a queued edit: a new link is only any use once the service has it.
  const reset = async () => {
    setBusy(true);
    try {
      const api = await browserApi();
      const etag = client.getQueryData<ApiResult<MyRack>>(keys.myRack)?.etag ?? '';
      rackChangedElsewhere(client, await api.resetLinkKey({ ifMatch: etag }));
      setStatus(text.resetDone);
    } catch {
      setStatus(text.resetFailed);
      void client.invalidateQueries({ queryKey: keys.myRack });
    } finally {
      setBusy(false);
      close();
    }
  };

  return (
    <div className={styles.stack}>
      <CopyField
        label={text.link}
        value={`${origin}/@${rack.owner.handle}?key=${rack.linkKey}`}
        action={text.copy}
      />
      {asking ? (
        <>
          <p>{text.resetWarning}</p>
          <div className={styles.actions}>
            <Button look="danger" busy={busy} onClick={() => void reset()}>
              {text.resetConfirm}
            </Button>
            <Button onClick={close}>{text.resetKeep}</Button>
          </div>
        </>
      ) : (
        <div ref={start}>
          <Button look="plain" onClick={() => setAsking(true)} data-needs-script>
            {text.reset}
          </Button>
        </div>
      )}
      <p role="status" className={styles.status}>
        {status}
      </p>
    </div>
  );
}
