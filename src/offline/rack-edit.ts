import type { AppRef } from '~/api/contract/catalogue';
import type { AddItem, EditRack, EditStopped, MyRack } from '~/api/contract/racks';

/** Every change someone can make to their own rack. Each can be sent now or wait for a connection. */
export type RackEdit =
  | { kind: 'add'; input: AddItem; app: AppRef }
  | { kind: 'import'; items: { input: AddItem; app: AppRef }[] }
  | { kind: 'note'; itemId: string; note: string; acceptPrivacyWarning?: boolean }
  | { kind: 'remove'; itemId: string }
  | { kind: 'restore'; stoppedId: string }
  | { kind: 'reason'; stoppedId: string; input: EditStopped }
  | { kind: 'forget'; stoppedId: string }
  | { kind: 'reorder'; itemIds: string[] }
  | { kind: 'rack'; input: EditRack };

export interface EditOutcome {
  /** `waiting` means it is saved on this device and will be sent later. */
  status: 'saved' | 'waiting';
  rack: MyRack;
}

export interface MyRackState {
  /** The service's copy with waiting edits already applied. */
  rack: MyRack;
  savedAt: string | null;
  /** How many edits are on this device only. */
  waiting: number;
  syncing: boolean;
  /** Set when the rack also changed somewhere else and the two do not fit together. */
  conflict: { mine: MyRack; theirs: MyRack } | null;
  /** Rejects with `ApiError` when the service refuses, for example for private-looking text. */
  edit: (edit: RackEdit) => Promise<EditOutcome>;
  resolveConflict: (keep: 'mine' | 'theirs') => Promise<void>;
}
