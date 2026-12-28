import type { Hardware } from '~/api/contract/racks';
import { hardwareNames, systemNames } from './vocabulary';

/** Over the apps on no machine, where others are on one. */
export const nowhere = 'No machine given';

const plain = ({ name, kind, system }: Hardware) =>
  name ?? (system === 'other' ? hardwareNames[kind] : `${hardwareNames[kind]} with ${systemNames[system]}`);

/** What to call each machine, by id: its name, or what it is. Two that would read the same get a number. */
export function machineLabels(hardware: Hardware[]): Map<string, string> {
  const times = new Map<string, number>();
  return new Map(
    hardware.map((one) => {
      const label = plain(one);
      const nth = (times.get(label) ?? 0) + 1;
      times.set(label, nth);
      return [one.id, nth === 1 ? label : `${label} (${nth})`];
    }),
  );
}
