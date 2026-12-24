import { type SubmitEvent, useState } from 'react';
import { type HardwareKind, type HostSystem, type MyRack } from '~/api/contract/racks';
import { SelectField, TextField } from '~/components/Field';
import { useHydrated } from '~/components/hydration';
import { hardwareNames, systemNames } from '~/messages/vocabulary';
import { optionalNumber } from './hardware-input';
import { messages } from './messages';
import styles from './welcome.module.css';

const text = messages.hardware;

interface HardwareStepProps {
  rack: MyRack;
  formId: string;
  onSave: (
    hardware: {
      kind: HardwareKind;
      system: HostSystem;
      memoryGb: number | null;
      storageTb: number | null;
    }[],
  ) => void;
}

/** Fills in the first machine and leaves any others as they are. */
export function HardwareStep({ rack, formId, onSave }: HardwareStepProps) {
  const [first, ...others] = rack.hardware;
  const [kind, setKind] = useState<HardwareKind>(first?.kind ?? 'mini-pc');
  const [system, setSystem] = useState<HostSystem>(first?.system ?? 'debian');
  const [memory, setMemory] = useState(first?.memoryGb?.toString() ?? '');
  const [storage, setStorage] = useState(first?.storageTb?.toString() ?? '');
  const [tried, setTried] = useState(false);
  const hydrated = useHydrated();
  const memoryGb = optionalNumber(memory, 1, 4096, true);
  const storageTb = optionalNumber(storage, 0, 10_000, false);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setTried(true);
    const wrong = memoryGb === undefined ? 'memory' : storageTb === undefined ? 'storage' : null;
    if (wrong) {
      const field = event.currentTarget.elements.namedItem(wrong);
      if (field instanceof HTMLElement) field.focus();
    }
    if (memoryGb === undefined || storageTb === undefined) return;
    const rest = others.map(({ id: _, ...one }) => one);
    onSave([{ kind, system, memoryGb, storageTb }, ...rest]);
  }

  return (
    <form id={formId} method="post" className={styles.narrow} onSubmit={submit} noValidate>
      <div className={styles.panelFields}>
        <p>{text.lead}</p>
        <SelectField
          label={text.kind}
          value={kind}
          disabled={!hydrated}
          // The options are exactly the contract's kinds.
          onChange={(event) => setKind(event.target.value as HardwareKind)}
        >
          {Object.entries(hardwareNames).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={text.system}
          value={system}
          disabled={!hydrated}
          // The options are exactly the contract's systems.
          onChange={(event) => setSystem(event.target.value as HostSystem)}
        >
          {Object.entries(systemNames).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </SelectField>
        <TextField
          label={text.memory}
          name="memory"
          inputMode="numeric"
          value={memory}
          readOnly={!hydrated}
          onChange={(event) => setMemory(event.target.value)}
          error={tried && memoryGb === undefined ? text.memoryError : null}
        />
        <TextField
          label={text.storage}
          name="storage"
          inputMode="decimal"
          value={storage}
          readOnly={!hydrated}
          onChange={(event) => setStorage(event.target.value)}
          error={tried && storageTb === undefined ? text.storageError : null}
        />
      </div>
    </form>
  );
}
