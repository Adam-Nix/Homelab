import { useEffect, useRef, useState } from 'react';
import type { AppRef } from '~/api/contract/catalogue';
import type { AddItem, StoppedItem } from '~/api/contract/racks';
import { ApiError } from '~/api/errors';
import { Button, ButtonLink } from '~/components/Button';
import { Icon } from '~/components/Icon';
import { MachineField } from '~/features/my-rack/MachineField';
import { NoteField } from '~/features/my-rack/NoteField';
import { SyncStatus } from '~/features/my-rack/SyncStatus';
import { useEdit } from '~/features/my-rack/use-edit';
import { SaveAnyway } from '~/features/privacy-check/PrivacyNotice';
import { PublicCaution } from '~/features/privacy-check/PublicCaution';
import { focusError } from '~/features/privacy-check/focus';
import { usePrivacyCheck } from '~/features/privacy-check/use-privacy-check';
import { categoryNames } from '~/messages/vocabulary';
import { appKey } from '~/offline/identity';
import type { MyRackState } from '~/offline/rack-edit';
import { machineOf } from '~/rules/machines';
import AppPicker from './AppPicker';
import styles from './AddApp.module.css';
import { messages } from './messages';

const text = messages.page;

interface Picked {
  input: AddItem;
  app: AppRef;
}

interface Added {
  app: AppRef;
  /** Its "stopped using" entry from before it was added again. */
  earlier?: StoppedItem;
}

interface Status {
  said: string;
  added?: Added;
}

/** Pick an app, say why if you like, add it, and do the next one. */
export function AddApp({ state }: { state: MyRackState }) {
  const [picked, setPicked] = useState<Picked | null>(null);
  const [status, setStatus] = useState<Status>({ said: '' });
  // Kept from one app to the next: several in a row are likely to be on the same machine.
  const [chosen, setHostId] = useState<string | null>(null);
  const hostId = machineOf(state.rack.hardware, { hostId: chosen });
  const picker = useRef<HTMLDivElement>(null);
  const said = useRef<HTMLDivElement>(null);
  const { run } = useEdit(state);
  const returning = useRef(false);

  // Back to the search box once it is on the page again.
  useEffect(() => {
    if (picked || !returning.current) return;
    returning.current = false;
    picker.current?.querySelector('input')?.focus();
  }, [picked]);

  const ready = () => {
    returning.current = true;
    setPicked(null);
  };

  const undo = async ({ app, earlier }: Added) => {
    const item = state.rack.items.find((one) => appKey(one.app) === appKey(app));
    if (!item) return;
    // The button goes, so focus moves to where the result is said.
    said.current?.focus();
    setStatus({ said: '' });
    const failed = text.failed(app.name);
    const before = new Set(state.rack.stopped.map((one) => one.id));
    const removed = await run({ kind: 'remove', itemId: item.id }, failed);
    const made = removed?.rack.stopped.find((one) => !before.has(one.id));
    if (!removed || !made) return;
    // Taking an add back leaves the "stopped using" list as it was before it.
    if (earlier && !removed.rack.stopped.some((one) => one.id === earlier.id)) {
      const { reason, note, movedTo } = earlier;
      const input = { reason, note, movedToAppId: movedTo?.id ?? null, acceptPrivacyWarning: true };
      await run({ kind: 'reason', stoppedId: made.id, input, movedTo }, failed);
    } else {
      await run({ kind: 'forget', stoppedId: made.id }, failed);
    }
    setStatus({ said: text.undone(app.name) });
  };

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>{text.title}</h1>
        <div className={styles.actions}>
          <ButtonLink to="/my-homelab" icon="back">
            {text.rack}
          </ButtonLink>
          <ButtonLink look="plain" to="/my-homelab/import">
            {text.import}
          </ButtonLink>
        </div>
      </header>
      <SyncStatus state={state} />
      <div role="status" className={styles.status} ref={said} tabIndex={-1}>
        {status.said && <p>{status.said}</p>}
        {status.added && (
          <Button look="plain" onClick={() => status.added && void undo(status.added)}>
            {text.undo}
          </Button>
        )}
      </div>
      <div className={styles.panel} ref={picker}>
        {picked ? (
          <Confirm
            picked={picked}
            state={state}
            hostId={hostId}
            onHost={setHostId}
            onCancel={ready}
            onAdded={(waiting, earlier) => {
              const { app } = picked;
              const { name } = app;
              setStatus({ said: waiting ? text.waiting(name) : text.added(name), added: { app, earlier } });
              ready();
            }}
          />
        ) : (
          <AppPicker
            ownAppIds={state.rack.items.map((item) => item.app.id)}
            onPick={(input, app) => {
              setStatus({ said: '' });
              setPicked({ input, app });
            }}
          />
        )}
      </div>
    </div>
  );
}

interface ConfirmProps {
  picked: Picked;
  state: MyRackState;
  onAdded: (waiting: boolean, earlier?: StoppedItem) => void;
  onCancel: () => void;
  hostId: string | null;
  onHost: (hostId: string | null) => void;
}

function Confirm({ picked, state, onAdded, onCancel, hostId, onHost }: ConfirmProps) {
  const { input, app } = picked;
  const { hardware } = state.rack;
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState(false);
  const privacy = usePrivacyCheck(note);
  const { run } = useEdit(state);
  const form = useRef<HTMLFormElement>(null);
  // The picker has gone, so focus moves to what comes next.
  useEffect(() => form.current?.querySelector<HTMLElement>('[data-first]')?.focus(), []);

  const send = async (accept: true | undefined) => {
    setBusy(true);
    setFailed('');
    const earlier = state.rack.stopped.find((one) => appKey(one.app) === appKey(app));
    try {
      const outcome = await state.edit({
        kind: 'add',
        // A typed-in app may already have been accepted when it was described.
        input: {
          ...input,
          note: note.trim(),
          ...(hostId !== null && { hostId }),
          acceptPrivacyWarning: accept ?? input.acceptPrivacyWarning,
        },
        app,
      });
      onAdded(outcome.status === 'waiting', earlier);
    } catch (error) {
      // The privacy check handles its own refusals.
      if (error instanceof ApiError && error.status === 422) throw error;
      const taken = error instanceof ApiError && error.status === 409;
      setFailed(taken ? text.taken(app.name) : text.failed(app.name));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      ref={form}
      className={styles.confirm}
      onSubmit={(event) => {
        event.preventDefault();
        const { currentTarget } = event;
        privacy
          .save(send)
          .then((saved) => saved || focusError(currentTarget))
          .catch(() => setFailed(text.failed(app.name)));
      }}
    >
      <h2 className={styles.app}>
        <Icon name={app.category} />
        {app.name}
      </h2>
      <p className={styles.quiet}>
        {categoryNames[app.category]}
        {app.summary && `. ${app.summary}`}
      </p>
      <PublicCaution
        apps={[app]}
        visibility={state.rack.visibility}
        onLinkOnly={() => void run({ kind: 'rack', input: { visibility: 'link' } }, text.failed(app.name))}
      />
      <NoteField
        label={text.note}
        value={note}
        onChange={setNote}
        hint={privacy.hint}
        error={privacy.error}
      />
      <MachineField hardware={hardware} value={hostId} onChange={onHost} />
      {failed && <p role="alert">{failed}</p>}
      <div className={styles.actions}>
        <Button type="submit" look="main" icon="add" busy={busy} data-first>
          {text.add}
        </Button>
        <SaveAnyway privacy={privacy} send={send} busy={busy} />
        <Button onClick={onCancel}>{text.other}</Button>
      </div>
    </form>
  );
}
