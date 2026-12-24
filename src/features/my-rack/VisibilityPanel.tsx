import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { browserApi } from '~/api/browser-client';
import type { ApiResult } from '~/api/client';
import type { MyRack, Visibility } from '~/api/contract/racks';
import { keys } from '~/api/queries';
import { useSite } from '~/app/site';
import { Button } from '~/components/Button';
import { Choice } from '~/components/Field';
import { ProblemHint } from '~/features/auth/ProblemHint';
import { PublicCaution } from '~/features/privacy-check/PublicCaution';
import { useUnsentVisibility } from '~/features/privacy-check/use-unsent-visibility';
import { CopyField } from '~/features/rack/ShareDialog';
import { visibilityOptions } from '~/messages/vocabulary';
import type { MyRackState } from '~/offline/rack-edit';
import { rackChangedElsewhere } from '~/offline/rack-changed';
import styles from './panels.module.css';
import { messages } from './messages';
import { useEdit } from './use-edit';

const text = messages.visibility;

export function VisibilityPanel({ state }: { state: MyRackState }) {
  const { visibility } = state.rack;
  const { run } = useEdit(state);
  const [saved, setSaved] = useState(false);
  const [sending, setSending] = useState(false);
  // Read from the queue, so that it is still said after a reload, until the change has gone.
  const unsent = useUnsentVisibility();
  const waiting = unsent && (unsent.kept ? text.waiting : text.unkept);
  const status = unsent ? (sending ? '' : waiting) : saved ? text.saved : '';

  const choose = async (next: Visibility) => {
    setSaved(false);
    setSending(true);
    const outcome = await run({ kind: 'rack', input: { visibility: next } }, messages.failed.setting);
    setSaved(outcome?.status === 'saved');
    setSending(false);
  };

  return (
    <section className={styles.panel}>
      <h2>{text.title}</h2>
      <Choice
        legend={text.title}
        name="visibility"
        value={visibility}
        options={visibilityOptions}
        onChange={(next) => void choose(next)}
      />
      <p role="status" className={styles.status}>
        {status}
      </p>
      <PublicCaution
        apps={state.rack.items.map((item) => item.app)}
        visibility={visibility}
        onLinkOnly={() => void choose('link')}
      />
      {visibility === 'link' && !unsent && <PrivateLink rack={state.rack} />}
    </section>
  );
}

function PrivateLink({ rack }: { rack: MyRack }) {
  const { origin } = useSite();
  const client = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<unknown>(null);
  const start = useRef<HTMLDivElement>(null);

  const asked = useRef(false);

  // Each of these buttons replaces the other, so focus follows.
  useEffect(() => {
    if (asking || asked.current) start.current?.querySelector<HTMLElement>('[data-next]')?.focus();
    asked.current = asking;
  }, [asking]);

  const close = () => setAsking(false);

  // Not a queued edit: a new link is only any use once the service has it.
  const reset = async () => {
    setBusy(true);
    setError(null);
    setStatus('');
    try {
      const api = await browserApi();
      const etag = client.getQueryData<ApiResult<MyRack>>(keys.myRack)?.etag ?? '';
      rackChangedElsewhere(client, await api.resetLinkKey({ ifMatch: etag }));
      setStatus(text.resetDone);
    } catch (problem) {
      setError(problem);
      void client.invalidateQueries({ queryKey: keys.myRack });
    } finally {
      setBusy(false);
      close();
    }
  };

  return (
    <div className={styles.stack} ref={start}>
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
            <Button data-next onClick={close}>
              {text.resetKeep}
            </Button>
          </div>
        </>
      ) : (
        <div>
          <Button look="plain" data-next onClick={() => setAsking(true)} data-needs-script>
            {text.reset}
          </Button>
        </div>
      )}
      <p role="status" className={styles.status}>
        {status}
      </p>
      {error !== null && (
        <div role="alert">
          <ProblemHint error={error} />
        </div>
      )}
    </div>
  );
}
