import type { Hardware, HardwareInput, RackItem } from '~/api/contract/racks';

/** What a list of machines says, leaving ids aside. */
export const describeHardware = (hardware: Omit<HardwareInput, 'id'>[]) =>
  JSON.stringify(
    hardware.map((one) => [one.kind, one.system, one.memoryGb, one.storageTb, one.name ?? null]),
  );

const specs = ({ kind, system, memoryGb, storageTb }: HardwareInput) =>
  JSON.stringify([kind, system, memoryGb, storageTb]);

/**
 * The new list of machines, each with an id. An entry with an id keeps it, so that the apps on that
 * machine stay on it. One without comes from a tab opened before machines had names: it is taken
 * for a machine that says the same, and keeps the name that tab knew nothing of.
 */
export function machinesFrom(given: HardwareInput[], before: Hardware[], newId: () => string): Hardware[] {
  const used = new Set<string>();
  const asked = new Set(given.map((one) => one.id));
  return given.map(({ id: wanted, name, ...rest }) => {
    const old =
      wanted === undefined &&
      before.find((one) => !used.has(one.id) && !asked.has(one.id) && specs(one) === specs(rest));
    const id = old ? old.id : wanted !== undefined && !used.has(wanted) ? wanted : newId();
    used.add(id);
    const called = (old ? old.name : name)?.trim();
    return { id, ...rest, ...(called ? { name: called } : {}) };
  });
}

/**
 * The machine an app runs on, or null. An app keeps pointing at a machine that was taken off the
 * list, so that undoing it puts everything back. Until then it is on none.
 */
export const machineOf = (hardware: Hardware[], item: Pick<RackItem, 'hostId'>): string | null =>
  hardware.find((one) => one.id === item.hostId)?.id ?? null;
