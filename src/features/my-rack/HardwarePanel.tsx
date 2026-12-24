import { useRef, useState } from 'react';
import type { Hardware, HardwareInput } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { useToasts } from '~/components/Toasts';
import { messages as rackMessages } from '~/features/rack/messages';
import { hardwareNames, systemNames } from '~/messages/vocabulary';
import type { MyRackState } from '~/offline/rack-edit';
import { HardwareForm } from './HardwareForm';
import styles from './panels.module.css';
import { messages } from './messages';
import { saveWords } from './save-words';
import { useEdit } from './use-edit';

const text = messages.hardware;
const most = 12;

const inputOf = ({ id: _, ...rest }: Hardware): HardwareInput => rest;

const describe = (host: Hardware) =>
  [
    hardwareNames[host.kind],
    host.memoryGb === null ? null : rackMessages.memory(host.memoryGb),
    host.storageTb === null ? null : rackMessages.storage(host.storageTb),
  ]
    .filter(Boolean)
    .join(', ');

export function HardwarePanel({ state }: { state: MyRackState }) {
  const { hardware } = state.rack;
  /** The ID being edited, or "new". */
  const [editing, setEditing] = useState<string | null>(null);
  const { run, busy } = useEdit(state);
  const { say } = useToasts();
  const heading = useRef<HTMLHeadingElement>(null);

  const save = async (list: HardwareInput[]) => {
    return run({ kind: 'rack', input: { hardware: list } }, messages.failed.setting);
  };
  const close = () => {
    setEditing(null);
    heading.current?.focus();
  };
  const submit = async (next: HardwareInput) => {
    const list = hardware.map(inputOf);
    const at = hardware.findIndex((host) => host.id === editing);
    if (at < 0) list.push(next);
    else list[at] = next;
    const outcome = await save(list);
    if (!outcome) return;
    say(saveWords(outcome, text.saved));
    close();
  };
  /** The system's name, and which one it is where several machines run the same. */
  const named = (host: Hardware) => {
    const alike = hardware.filter((one) => one.system === host.system);
    const name = systemNames[host.system];
    return alike.length > 1 ? text.nth(name, alike.indexOf(host) + 1, alike.length) : name;
  };
  const remove = (host: Hardware) => {
    const before = hardware.map(inputOf);
    heading.current?.focus();
    void save(hardware.filter((one) => one.id !== host.id).map(inputOf)).then((done) => {
      if (!done) return;
      const name = systemNames[host.system];
      const undo = () => void save(before).then((back) => back && say(saveWords(back, text.backAgain(name))));
      say(saveWords(done, text.removed(name)), { undo });
    });
  };

  return (
    <section className={styles.panel}>
      <h2 ref={heading} tabIndex={-1}>
        {text.title}
      </h2>
      {hardware.length === 0 && <p>{text.none}</p>}
      <ul role="list" className={styles.list}>
        {hardware.map((host) => (
          <li key={host.id} className={styles.entry}>
            {editing === host.id ? (
              <HardwareForm
                initial={inputOf(host)}
                busy={busy}
                onSave={(next) => void submit(next)}
                onCancel={close}
              />
            ) : (
              <div className={styles.between}>
                <p>
                  <strong>{systemNames[host.system]}</strong>
                  <span className={styles.quietBlock}>{describe(host)}</span>
                </p>
                <div className={styles.actions}>
                  <Button
                    look="plain"
                    aria-label={text.edit(named(host))}
                    onClick={() => setEditing(host.id)}
                    data-needs-script
                  >
                    {text.editShort}
                  </Button>
                  <Button
                    look="plain"
                    aria-label={text.remove(named(host))}
                    onClick={() => remove(host)}
                    data-needs-script
                  >
                    {text.removeShort}
                  </Button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {editing === 'new' ? (
        <HardwareForm busy={busy} onSave={(next) => void submit(next)} onCancel={close} />
      ) : hardware.length >= most ? (
        <p>{text.full}</p>
      ) : (
        <div>
          <Button icon="add" onClick={() => setEditing('new')} data-needs-script>
            {text.add}
          </Button>
        </div>
      )}
    </section>
  );
}
