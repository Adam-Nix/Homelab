import type { AppRef } from '~/api/contract/catalogue';
import type { Problem } from '~/api/contract/primitives';
import type { AddItem, EditRack, EditStopped, MyRack } from '~/api/contract/racks';

/** Every change someone can make to their own rack. Each can be sent now or wait for a connection. */
export type RackEdit =
  | { kind: 'add'; input: AddItem; app: AppRef }
  | { kind: 'import'; items: { input: AddItem; app: AppRef }[] }
  | { kind: 'note'; itemId: string; note: string; acceptPrivacyWarning?: boolean }
  | { kind: 'remove'; itemId: string }
  | { kind: 'restore'; stoppedId: string }
  // `movedTo` names the app behind `input.movedToAppId`, so it can be shown before it is sent.
  | { kind: 'reason'; stoppedId: string; input: EditStopped; movedTo?: AppRef | null }
  | { kind: 'forget'; stoppedId: string }
  | { kind: 'reorder'; itemIds: string[] }
  | { kind: 'place'; places: { itemId: string; hostId: string | null }[] }
  | { kind: 'rack'; input: EditRack };

export interface EditOutcome {
  /** `waiting` means it is saved on this device and will be sent later. */
  status: 'saved' | 'waiting';
  rack: MyRack;
  /** False when a waiting edit would not survive closing the page. */
  kept?: boolean;
}

export interface MyRackState {
  /** The service's copy with waiting edits already applied. */
  rack: MyRack;
  savedAt: string | null;
  /** How many edits are on this device only. */
  waiting: number;
  syncing: boolean;
  /** Set when the rack also changed somewhere else and the two do not fit together. */
  /** `id` names the two versions, so that a choice can say which it was made between. */
  conflict: { mine: MyRack; theirs: MyRack; id?: string } | null;
  /** Rejects with `ApiError` when the service refuses, for example for private-looking text. */
  edit: (edit: RackEdit) => Promise<EditOutcome>;
  resolveConflict: (keep: 'mine' | 'theirs', shown?: string) => Promise<void>;
  /** Waiting edits the service later refused. They are no longer in `rack`. */
  refused: Refusal[];
  dismissRefusal: (key: string) => void;
  /** The change the service keeps failing on, which may be given up. It still counts as waiting. */
  /** `discard` says whether the account could be read again afterwards. */
  stuck?: { change: Refusal; discard: () => Promise<boolean> | undefined } | null;
  /** Waiting edits are kept until this person signs in again. */
  signInNeeded: boolean;
  /** False when this browser cannot store edits, so closing the page loses them. */
  keptAfterReload: boolean;
  /** The edits on this device only, oldest first. */
  queued: RackEdit[];
}

export interface Refusal {
  key: string;
  /** Ready to show. */
  message: string;
  /** Missing when what was stored could not be read. */
  edit?: RackEdit;
  /** Later edits that only made sense after this one, so that their words are not lost. */
  alsoDropped?: { key: string; edit: RackEdit }[];
  problem: Problem;
}
