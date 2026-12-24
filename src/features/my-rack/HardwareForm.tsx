import { useState } from 'react';
import { HardwareKind, HostSystem, type HardwareInput } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { SelectField, TextField } from '~/components/Field';
import { focusError } from '~/features/privacy-check/focus';
import { hardwareNames, systemNames } from '~/messages/vocabulary';
import { readAmount } from './hardware-input';
import styles from './panels.module.css';
import { messages } from './messages';

const text = messages.hardware;

interface HardwareFormProps {
  initial?: HardwareInput;
  busy: boolean;
  onSave: (hardware: HardwareInput) => void;
  onCancel: () => void;
}

interface Fields {
  kind: HardwareKind;
  system: HostSystem;
  memory: string;
  storage: string;
}

export function HardwareForm({ initial, busy, onSave, onCancel }: HardwareFormProps) {
  // Only what the person has changed, so that the rest follows the rack.
  const [picked, setPicked] = useState<Partial<Fields>>({});
  const {
    kind = initial?.kind ?? 'mini-pc',
    system = initial?.system ?? 'debian',
    memory = initial?.memoryGb?.toString() ?? '',
    storage = initial?.storageTb?.toString() ?? '',
  } = picked;
  const set = (next: Partial<Fields>) => setPicked((now) => ({ ...now, ...next }));
  const [tried, setTried] = useState(false);
  const memoryGb = readAmount(memory, 4096, 1, true);
  const storageTb = readAmount(storage, 10000, 0, false);

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (memoryGb !== undefined && storageTb !== undefined) {
          onSave({ kind, system, memoryGb, storageTb });
        } else focusError(event.currentTarget);
      }}
    >
      <SelectField
        label={text.kind}
        value={kind}
        // The form appears because someone asked for it, so typing starts here.
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        onChange={(event) =>
          set({ kind: HardwareKind.options.find((one) => one === event.target.value) ?? kind })
        }
      >
        {HardwareKind.options.map((one) => (
          <option key={one} value={one}>
            {hardwareNames[one]}
          </option>
        ))}
      </SelectField>
      <SelectField
        label={text.system}
        value={system}
        onChange={(event) =>
          set({ system: HostSystem.options.find((one) => one === event.target.value) ?? system })
        }
      >
        {HostSystem.options.map((one) => (
          <option key={one} value={one}>
            {systemNames[one]}
          </option>
        ))}
      </SelectField>
      <TextField
        label={text.memory}
        value={memory}
        inputMode="numeric"
        onChange={(event) => set({ memory: event.target.value })}
        error={tried && memoryGb === undefined ? text.memoryError : null}
      />
      <TextField
        label={text.storage}
        value={storage}
        inputMode="decimal"
        onChange={(event) => set({ storage: event.target.value })}
        error={tried && storageTb === undefined ? text.storageError : null}
      />
      <div className={styles.actions}>
        <Button type="submit" look="main" busy={busy}>
          {text.save}
        </Button>
        <Button onClick={onCancel}>{text.cancel}</Button>
      </div>
    </form>
  );
}
