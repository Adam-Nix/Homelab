import type { Hardware } from '~/api/contract/racks';
import { SelectField } from '~/components/Field';
import { machineLabels } from '~/messages/machines';
import { messages } from './messages';

interface MachineFieldProps {
  hardware: Hardware[];
  value: string | null;
  onChange: (hostId: string | null) => void;
  disabled?: boolean;
}

/** Which machine something runs on. With fewer than two there is nothing to ask. */
export function MachineField({ hardware, value, onChange, disabled }: MachineFieldProps) {
  if (hardware.length < 2) return null;
  return (
    <SelectField
      label={messages.machine.runsOn}
      value={value ?? ''}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value || null)}
    >
      <option value="">{messages.machine.unsaid}</option>
      {[...machineLabels(hardware)].map(([id, label]) => (
        <option key={id} value={id}>
          {label}
        </option>
      ))}
    </SelectField>
  );
}
