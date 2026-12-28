import { useState } from 'react';
import { HardwareKind, HostSystem, type HardwareInput } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { SelectField, TextField } from '~/components/Field';
import { SaveAnyway } from '~/features/privacy-check/PrivacyNotice';
import { focusError } from '~/features/privacy-check/focus';
import { usePrivacyCheck } from '~/features/privacy-check/use-privacy-check';
import { hardwareNames, systemNames } from '~/messages/vocabulary';
import { readAmount } from './hardware-input';
import styles from './panels.module.css';
import { messages } from './messages';

const text = messages.hardware;

interface HardwareFormProps {
  initial?: HardwareInput;
  busy: boolean;
  onSave: (hardware: HardwareInput, accept?: true) => Promise<void>;
  onCancel: () => void;
}

interface Fields {
  kind: HardwareKind;
  system: HostSystem;
  memory: string;
  storage: string;
  name: string;
}

export function HardwareForm({ initial, busy, onSave, onCancel }: HardwareFormProps) {
  // Only what the person has changed, so that the rest follows the rack.
  const [picked, setPicked] = useState<Partial<Fields>>({});
  const {
    kind = initial?.kind ?? 'mini-pc',
    system = initial?.system ?? 'debian',
    memory = initial?.memoryGb?.toString() ?? '',
    storage = initial?.storageTb?.toString() ?? '',
    name = initial?.name ?? '',
  } = picked;
  const set = (next: Partial<Fields>) => setPicked((now) => ({ ...now, ...next }));
  const [tried, setTried] = useState(false);
  const memoryGb = readAmount(memory, 4096, 1, true);
  const storageTb = readAmount(storage, 10000, 0, false);
  const privacy = usePrivacyCheck(name);
  const fine = memoryGb !== undefined && storageTb !== undefined;
  const send = async (accept: true | undefined) => {
    if (!fine) return;
    const called = name.trim();
    await onSave({ kind, system, memoryGb, storageTb, ...(called && { name: called }) }, accept);
  };

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        const { currentTarget } = event;
        if (fine) void privacy.save(send).then((saved) => saved || focusError(currentTarget));
        else focusError(currentTarget);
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
        label={text.name}
        hint={privacy.hint ?? text.nameHint}
        value={name}
        maxLength={40}
        autoComplete="off"
        onChange={(event) => set({ name: event.target.value })}
        error={privacy.error}
      />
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
        <SaveAnyway privacy={privacy} send={send} busy={busy} />
        <Button onClick={onCancel}>{text.cancel}</Button>
      </div>
    </form>
  );
}
