import type { Hardware, RackItem } from '~/api/contract/racks';
import { machineLabels, nowhere } from '~/messages/machines';
import { machineOf } from '~/rules/machines';

export interface MachineGroup {
  id: string;
  label: string;
  hardware: Hardware[];
  items: RackItem[];
}

/**
 * One group for each machine, and one for the apps on none. Null while it would tell nothing more
 * than a single rack does: with fewer than two machines, or before any app was put on one.
 */
export function byMachine(hardware: Hardware[], items: RackItem[]): MachineGroup[] | null {
  if (hardware.length < 2 || items.every((item) => machineOf(hardware, item) === null)) return null;
  const labels = machineLabels(hardware);
  const on = (id: string | null) => items.filter((item) => machineOf(hardware, item) === id);
  const rest = on(null);
  return [
    ...hardware.map((one) => ({
      id: one.id,
      label: labels.get(one.id) ?? '',
      hardware: [one],
      items: on(one.id),
    })),
    ...(rest.length > 0 ? [{ id: 'nowhere', label: nowhere, hardware: [], items: rest }] : []),
  ];
}
