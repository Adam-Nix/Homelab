import type { MyRack } from '~/api/contract/racks';
import { hardwareNames, systemNames } from '~/messages/vocabulary';
import { messages } from './messages';

const text = messages.conflict;

export const describeHardware = ({ kind, system, memoryGb, storageTb }: MyRack['hardware'][number]) =>
  [
    hardwareNames[kind],
    systemNames[system],
    memoryGb !== null && text.memory(memoryGb),
    storageTb !== null && text.storage(storageTb),
  ]
    .filter(Boolean)
    .join(', ');
