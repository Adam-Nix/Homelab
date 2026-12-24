import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import type { AppRef } from '~/api/contract/catalogue';
import type { AddItem } from '~/api/contract/racks';
import { ApiError } from '~/api/errors';
import { Button, ButtonLink } from '~/components/Button';
import { Icon } from '~/components/Icon';
import { Bone } from '~/components/Skeleton';
import { NoteField } from '~/features/my-rack/NoteField';
import { useEdit } from '~/features/my-rack/use-edit';
import { SaveAnyway } from '~/features/privacy-check/PrivacyNotice';
import { PublicCaution } from '~/features/privacy-check/PublicCaution';
import { usePrivacyCheck } from '~/features/privacy-check/use-privacy-check';
import { categoryNames } from '~/messages/vocabulary';
import type { MyRackState } from '~/offline/rack-edit';
import styles from './AddApp.module.css';
import { messages } from './messages';

const AppPicker = lazy(() => import('./AppPicker'));

const text = messages.page;

interface Picked {
  input: AddItem;
  app: AppRef;
}

interface Status {
  said: string;
  added?: AppRef;
}

/** Pick an app, say why if you like, add it, and do the next one. */
export function AddApp({ state }: { state: MyRackState }) {
  const [picked, setPicked] = useState<Picked | null>(null);
  const [status, setStatus] = useState<Status>({ said: '' });
  const picker = useRef<HTMLDivElement>(null);
  const { run } = useEdit(state);

  const ready = () => {
    setPicked(null);
    requestAnimationFrame(() => picker.current?.querySelector('input')?.focus());
  };

  const undo = async (app: AppRef) => {
    const mine = (name: { app: AppRef }) => name.app.name === app.name;
    const item = state.rack.items.find(mine);
    if (!item) return;
    setStatus({ said: '' });
    const failed = text.failed(app.name);
    const removed = await run({ kind: 'remove', itemId: item.id }, failed);
    const stopped = removed?.rack.stopped.find(mine);
    if (!stopped) return;
    // Taking an add back should leave no "stopped using" entry behind.
    await run({ kind: 'forget', stoppedId: stopped.id }, failed);
    setStatus({ said: text.undone(app.name) });
  };

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>{text.title}</h1>
        <div className={styles.actions}>
          <ButtonLink to="/my-rack" icon="back">
            {text.rack}
          </ButtonLink>
          <ButtonLink look="plain" to="/my-rack/import">
            {text.import}
          </ButtonLink>
        </div>
      </header>
      <div role="status" className={styles.status}>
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
            onCancel={ready}
            onAdded={(waiting) => {
              const { name } = picked.app;
              setStatus({ said: waiting ? text.waiting(name) : text.added(name), added: picked.app });
              ready();
            }}
          />
        ) : (
          <Suspense fallback={<Bone size="unit" />}>
            <AppPicker
              ownAppIds={state.rack.items.map((item) => item.app.id)}
              onPick={(input, app) => {
                setStatus({ said: '' });
                setPicked({ input, app });
              }}
            />
          </Suspense>
        )}
      </div>
    </div>
  );
}

interface ConfirmProps {
  picked: Picked;
  state: MyRackState;
  onAdded: (waiting: boolean) => void;
  onCancel: () => void;
}

function Confirm({ picked, state, onAdded, onCancel }: ConfirmProps) {
  const { input, app } = picked;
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
    try {
      const outcome = await state.edit({
        kind: 'add',
        // A typed-in app may already have been accepted when it was described.
        input: { ...input, note: note.trim(), acceptPrivacyWarning: accept ?? input.acceptPrivacyWarning },
        app,
      });
      onAdded(outcome.status === 'waiting');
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
        privacy.save(send).catch(() => setFailed(text.failed(app.name)));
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
        app={app}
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
      {failed && <p role="alert">{failed}</p>}
      <div className={styles.actions}>
        <Button type="submit" look="main" icon="add" busy={busy} data-first>
          {text.add}
        </Button>
        <SaveAnyway privacy={privacy} busy={busy} />
        <Button onClick={onCancel}>{text.other}</Button>
      </div>
    </form>
  );
}
