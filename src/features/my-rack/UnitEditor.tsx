import { useState } from 'react';
import { Link } from 'react-router';
import type { RackItem, Visibility } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { Icon } from '~/components/Icon';
import { Time } from '~/components/Time';
import { useToasts } from '~/components/Toasts';
import { PublicCaution } from '~/features/privacy-check/PublicCaution';
import { SaveAnyway } from '~/features/privacy-check/PrivacyNotice';
import { focusError } from '~/features/privacy-check/focus';
import { usePrivacyCheck } from '~/features/privacy-check/use-privacy-check';
import { messages as rackMessages } from '~/features/rack/messages';
import { machineLabels } from '~/messages/machines';
import { categoryNames } from '~/messages/vocabulary';
import type { MyRackState } from '~/offline/rack-edit';
import { machineOf } from '~/rules/machines';
import { MachineField } from './MachineField';
import { NoteField } from './NoteField';
import styles from './panels.module.css';
import { messages } from './messages';
import { saveWords } from './save-words';
import { useEdit } from './use-edit';

const text = messages.note;
const details = rackMessages.details;

interface UnitEditorProps {
  item: RackItem;
  state: MyRackState;
  visibility: Visibility;
  /**
   * Typed earlier and not saved. Read once: what is in the field is held here,
   * and the page gets a copy of it, so that closing the drawer loses nothing.
   */
  draft: string | undefined;
  onDraft: (note: string) => void;
  /** Told what was saved, as it was typed. */
  onSaved: (sent: string) => void;
  onRemove: () => void;
}

/** What the drawer of one unit holds when the rack is yours. */
export function UnitEditor(props: UnitEditorProps) {
  const { item, state, visibility, onDraft } = props;
  const { app } = item;
  const { hardware } = state.rack;
  const { say } = useToasts();
  const [typed, setTyped] = useState(props.draft);
  const note = typed ?? item.note;
  const privacy = usePrivacyCheck(note);
  const { run, busy } = useEdit(state);
  const [outcome, setOutcome] = useState<'saved' | 'waiting' | null>(null);
  const waiting = state.queued.some((edit) => edit.kind === 'note' && edit.itemId === item.id);
  // "It will be sent" stops being true once it has been sent, or turned down.
  const status =
    outcome === 'saved'
      ? text.saved
      : outcome === 'waiting' && waiting
        ? state.keptAfterReload
          ? text.waiting
          : text.unkept
        : '';

  const send = async (accept: true | undefined) => {
    const result = await run(
      { kind: 'note', itemId: item.id, note: note.trim(), acceptPrivacyWarning: accept },
      text.failed,
    );
    if (!result) return;
    setOutcome(result.status);
    setTyped((now) => (now === note ? undefined : now));
    props.onSaved(note);
  };

  return (
    <div className={styles.stack}>
      <p className={styles.quiet}>
        <Icon name={app.category} size="s" />
        {categoryNames[app.category]}
      </p>
      {app.summary && <p>{app.summary}</p>}
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          setOutcome(null);
          const { currentTarget } = event;
          void privacy.save(send).then((saved) => saved || focusError(currentTarget));
        }}
      >
        <NoteField
          value={note}
          onChange={(next) => {
            setOutcome(null);
            setTyped(next);
            onDraft(next);
          }}
          hint={privacy.hint}
          error={privacy.error}
        />
        <div className={styles.actions}>
          <Button type="submit" look="main" busy={busy} data-needs-script>
            {text.save}
          </Button>
          <SaveAnyway privacy={privacy} send={send} busy={busy} />
        </div>
        <p role="status" className={styles.status}>
          {status}
        </p>
      </form>
      <MachineField
        hardware={hardware}
        value={machineOf(hardware, item)}
        disabled={busy}
        onChange={(hostId) =>
          void run({ kind: 'place', places: [{ itemId: item.id, hostId }] }, messages.failed.setting).then(
            (done) => {
              const label = hostId === null ? undefined : machineLabels(hardware).get(hostId);
              if (done) say(saveWords(done, messages.machine.moved(app.name, label)));
            },
          )
        }
      />
      <PublicCaution
        apps={[app]}
        visibility={visibility}
        busy={busy}
        onLinkOnly={() => void run({ kind: 'rack', input: { visibility: 'link' } }, messages.failed.setting)}
      />
      <dl className={styles.facts}>
        <div>
          <dt>{details.added}</dt>
          <dd>
            <Time iso={item.addedAt} />
          </dd>
        </div>
        {item.creditedTo && (
          <div>
            <dt>{details.credit}</dt>
            <dd>
              <Link to={`/@${item.creditedTo.handle}`}>{item.creditedTo.displayName}</Link>
            </dd>
          </div>
        )}
      </dl>
      {app.slug ? (
        <Link className={styles.link} to={`/apps/${app.slug}`}>
          {details.appPage(app.name)}
        </Link>
      ) : (
        <p>{details.custom}</p>
      )}
      <div>
        <Button look="plain" icon="remove" onClick={props.onRemove} data-needs-script>
          {messages.unit.remove(app.name)}
        </Button>
      </div>
    </div>
  );
}
