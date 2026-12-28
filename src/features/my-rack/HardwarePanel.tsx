import { useRef } from 'react';
import type { Hardware, HardwareInput } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { useToasts } from '~/components/Toasts';
import { messages as rackMessages } from '~/features/rack/messages';
import { hardwareNames, systemNames } from '~/messages/vocabulary';
import type { MyRackState } from '~/offline/rack-edit';
import { newId } from '~/rules/new-id';
import { HardwareForm } from './HardwareForm';
import { MachineApps } from './MachineApps';
import styles from './panels.module.css';
import { messages } from './messages';
import { saveWords } from './save-words';
import { useEdit } from './use-edit';

const text = messages.hardware;
export const mostMachines = 12;

const describe = (host: Hardware) =>
  [
    host.name && systemNames[host.system],
    hardwareNames[host.kind],
    host.memoryGb === null ? null : rackMessages.memory(host.memoryGb),
    host.storageTb === null ? null : rackMessages.storage(host.storageTb),
  ]
    .filter(Boolean)
    .join(', ');

interface HardwarePanelProps {
  state: MyRackState;
  /** The id of the machine being changed, "new", or "apps:" and the id of one whose apps are chosen. */
  open: string | null;
  onOpen: (open: string | null) => void;
}

export function HardwarePanel({ state, open: editing, onOpen: setEditing }: HardwarePanelProps) {
  const { hardware, items } = state.rack;
  const { run, busy } = useEdit(state);
  const { say } = useToasts();
  const heading = useRef<HTMLHeadingElement>(null);

  const save = (list: HardwareInput[], accept?: true) =>
    run({ kind: 'rack', input: { hardware: list, acceptPrivacyWarning: accept } }, messages.failed.setting);
  const close = () => {
    setEditing(null);
    heading.current?.focus();
  };
  const submit = async (next: HardwareInput, accept?: true) => {
    // Its id is made here, so that apps can be put on it at once, also with no connection.
    const id = editing === 'new' || editing === null ? `hw_${newId()}` : editing;
    const machine = { ...next, id };
    const known = hardware.some((host) => host.id === id);
    const list = known ? hardware.map((host) => (host.id === id ? machine : host)) : [...hardware, machine];
    const outcome = await save(list, accept);
    if (!outcome) return;
    say(saveWords(outcome, text.saved));
    if (!known && list.length > 1 && items.length > 0) setEditing(`apps:${id}`);
    else close();
  };
  const place = async (places: { itemId: string; hostId: string | null }[]) => {
    if (places.length > 0) {
      const outcome = await run({ kind: 'place', places }, messages.failed.setting);
      if (!outcome) return;
      say(saveWords(outcome, messages.machine.saved));
    }
    close();
  };
  /** The system's name, and which one it is where several machines run the same. */
  const named = (host: Hardware) => {
    const name = host.name ?? systemNames[host.system];
    const alike = hardware.filter((one) => (one.name ?? systemNames[one.system]) === name);
    return alike.length > 1 ? text.nth(name, alike.indexOf(host) + 1, alike.length) : name;
  };
  const remove = (host: Hardware) => {
    const before = hardware;
    heading.current?.focus();
    void save(hardware.filter((one) => one.id !== host.id)).then((done) => {
      if (!done) return;
      const name = host.name ?? systemNames[host.system];
      // Its name was theirs to give before, so nobody is asked about it again.
      const undo = () =>
        void save(before, true).then((back) => back && say(saveWords(back, text.backAgain(name))));
      say(saveWords(done, text.removed(name)), { undo });
    });
  };

  return (
    <section className={styles.panel}>
      <h2 ref={heading} tabIndex={-1}>
        {text.title}
      </h2>
      {hardware.length === 0 && <p>{text.none}</p>}
      {hardware.length === 1 && <p>{text.some}</p>}
      <ul role="list" className={styles.list}>
        {hardware.map((host) => (
          <li key={host.id} className={styles.entry}>
            {editing === host.id ? (
              <HardwareForm initial={host} busy={busy} onSave={submit} onCancel={close} />
            ) : editing === `apps:${host.id}` ? (
              <MachineApps
                id={host.id}
                rack={state.rack}
                busy={busy}
                onSave={(places) => void place(places)}
                onCancel={close}
              />
            ) : (
              <div className={styles.between}>
                <p>
                  <strong>{host.name ?? systemNames[host.system]}</strong>
                  <span className={styles.quietBlock}>{describe(host)}</span>
                </p>
                <div className={styles.actions}>
                  {hardware.length > 1 && items.length > 0 && (
                    <Button
                      look="plain"
                      aria-label={messages.machine.chooseFor(named(host))}
                      onClick={() => setEditing(`apps:${host.id}`)}
                      data-needs-script
                    >
                      {messages.machine.choose}
                    </Button>
                  )}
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
        <HardwareForm busy={busy} onSave={submit} onCancel={close} />
      ) : hardware.length >= mostMachines ? (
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
