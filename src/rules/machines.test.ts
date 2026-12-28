import { describe, expect, it } from 'vitest';
import type { Hardware } from '~/api/contract/racks';
import { machineLabels } from '~/messages/machines';
import { machineOf, machinesFrom } from './machines';

const specs = { kind: 'raspberry-pi', system: 'debian', memoryGb: 8, storageTb: null } as const;
const nas: Hardware = { ...specs, id: 'nas', kind: 'nas', name: 'NAS' };
const pi: Hardware = { ...specs, id: 'pi', name: 'Attic Pi' };

describe('machinesFrom', () => {
  const made = () => 'made';

  it('keeps the ids it is given, so that apps stay where they are', () => {
    expect(machinesFrom([{ ...pi, memoryGb: 4 }, nas], [nas, pi], made)).toEqual([
      { ...pi, memoryGb: 4 },
      nas,
    ]);
  });

  it('knows a machine again that came without its id, and keeps its name', () => {
    expect(machinesFrom([specs, { ...specs, kind: 'laptop' }], [nas, pi], made)).toEqual([
      pi,
      { ...specs, kind: 'laptop', id: 'made' },
    ]);
  });

  it('never gives two machines one id', () => {
    const ids = machinesFrom([pi, pi], [pi], made).map((one) => one.id);
    expect(ids).toEqual(['pi', 'made']);
  });

  it('leaves out an empty name', () => {
    expect(machinesFrom([{ ...pi, name: '' }], [pi], made)).toEqual([{ ...specs, id: 'pi' }]);
  });
});

it('takes an app on a machine that is gone for one on none', () => {
  expect(machineOf([nas], { hostId: 'pi' })).toBeNull();
  expect(machineOf([nas, pi], { hostId: 'pi' })).toBe('pi');
  expect(machineOf([nas], {})).toBeNull();
});

it('numbers machines that would read the same', () => {
  const labels = machineLabels([{ ...specs, id: 'a' }, { ...specs, id: 'b' }, nas]);
  expect([...labels.values()]).toEqual(['Raspberry Pi with Debian', 'Raspberry Pi with Debian (2)', 'NAS']);
});
