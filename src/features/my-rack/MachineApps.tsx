import { useEffect, useRef, useState } from 'react';
import { Button } from '~/components/Button';
import { Checkbox } from '~/components/Field';
import { machineLabels } from '~/messages/machines';
import type { MyRackState } from '~/offline/rack-edit';
import { machineOf } from '~/rules/machines';
import { messages } from './messages';
import styles from './panels.module.css';

const text = messages.machine;

interface Place {
  itemId: string;
  hostId: string | null;
}

interface MachineAppsProps {
  id: string;
  rack: MyRackState['rack'];
  busy: boolean;
  /** Only what changes; an empty list means that nothing did. */
  onSave: (places: Place[]) => void;
  onCancel: () => void;
}

/** Ticks for the apps that run on one machine. */
export function MachineApps({ id, rack, busy, onSave, onCancel }: MachineAppsProps) {
  const { hardware, items } = rack;
  const labels = machineLabels(hardware);
  const ticks = useRef<HTMLFieldSetElement>(null);
  // The list appears because someone asked for it, so they go on here.
  useEffect(() => ticks.current?.querySelector('input')?.focus(), []);
  // Only what the person has changed, so that the rest follows the rack.
  const [ticked, setTicked] = useState<ReadonlyMap<string, boolean>>(new Map());
  const isOn = (item: (typeof items)[number]) => ticked.get(item.id) ?? machineOf(hardware, item) === id;
  // The first time, with two machines, the apps that are not on this one can only be on the other.
  const other = hardware.find((one) => one.id !== id);
  const first = hardware.length === 2 && items.every((item) => machineOf(hardware, item) === null);
  const rest = first && other ? other.id : null;

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        const none = !items.some(isOn);
        onSave(
          items.flatMap((item) => {
            const was = machineOf(hardware, item);
            const hostId = isOn(item) ? id : was === id || (first && !none) ? rest : was;
            return hostId === was ? [] : [{ itemId: item.id, hostId }];
          }),
        );
      }}
    >
      <fieldset ref={ticks} className={styles.ticks}>
        <legend>{text.which(labels.get(id) ?? '')}</legend>
        {rest && <p>{text.rest(labels.get(rest) ?? '')}</p>}
        {items.map((item) => {
          const now = machineOf(hardware, item);
          return (
            <Checkbox
              key={item.id}
              label={item.app.name}
              hint={now && now !== id ? text.nowOn(labels.get(now) ?? '') : undefined}
              checked={isOn(item)}
              onChange={(event) => setTicked(new Map(ticked).set(item.id, event.target.checked))}
            />
          );
        })}
      </fieldset>
      <div className={styles.actions}>
        <Button type="submit" look="main" busy={busy}>
          {text.saveApps}
        </Button>
        <Button onClick={onCancel}>{messages.hardware.cancel}</Button>
      </div>
    </form>
  );
}
