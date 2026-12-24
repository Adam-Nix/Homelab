import type { Hardware } from '~/api/contract/racks';
import { hardwareNames, systemNames } from '~/messages/vocabulary';
import { messages } from './messages';

/** One machine on one line: "Mini PC with Proxmox, 32 GB memory, 4 TB storage". */
export function hardwareLine({ kind, system, memoryGb, storageTb }: Hardware) {
  return [
    system === 'other' ? hardwareNames[kind] : `${hardwareNames[kind]} with ${systemNames[system]}`,
    memoryGb === null ? null : messages.row.memory(memoryGb),
    storageTb === null ? null : messages.row.storage(storageTb),
  ]
    .filter(Boolean)
    .join(', ');
}
