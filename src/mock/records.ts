import type { AppRef, CatalogueApp, StopReason } from '~/api/contract/catalogue';
import type { NotificationKind, Report, Settings } from '~/api/contract/account';
import type { Finish, HardwareInput, Hardware, Visibility } from '~/api/contract/racks';

/** One catalogue entry as written in `catalogue.ts`. */
export interface CatalogueSeed extends Omit<CatalogueApp, 'id'> {
  description: string;
  officialUrl: string;
  /** Slugs of apps that do a similar job. */
  similar: string[];
}

/** One made-up person as written in `people.ts`. */
export interface PersonSeed {
  handle: string;
  displayName: string;
  bio: string;
  joinedDaysAgo: number;
  visibility: Visibility;
  finish: Finish;
  hardware: HardwareInput[];
  /** Top of the rack first. A string is a catalogue slug with no note. */
  apps: (string | { app: string; note?: string; addedDaysAgo?: number; creditedTo?: string })[];
  stopped: { app: string; reason: StopReason | null; note?: string; movedTo?: string; daysAgo: number }[];
  follows: string[];
  followsApps: string[];
  moderator?: true;
}

export interface ItemRecord {
  id: string;
  app: AppRef;
  note: string;
  addedAt: string;
  creditedTo: string | null;
}

export interface StoppedRecord {
  id: string;
  app: AppRef;
  reason: StopReason | null;
  note: string;
  movedToAppId: string | null;
  stoppedAt: string;
  /** The item as it was and where it sat, so that undo can put it back. */
  was: { item: ItemRecord; index: number };
}

export interface PersonRecord {
  id: string;
  handle: string;
  displayName: string;
  bio: string;
  email: string | null;
  passkeyIds: string[];
  joinedAt: string;
  sample: boolean;
  moderator: boolean;
  settings: Settings['notifications'];
  rack: {
    visibility: Visibility;
    /** Hidden by a moderator, whatever the owner chose. */
    hiddenByModerator: boolean;
    finish: Finish;
    hardware: Hardware[];
    items: ItemRecord[];
    stopped: StoppedRecord[];
    linkKey: string;
    /** Goes up by one on every edit; the ETag is made from it. */
    version: number;
    updatedAt: string;
  };
  wants: { id: string; appId: string; from: string | null; savedAt: string }[];
  followsPeople: string[];
  followsApps: string[];
  blocked: string[];
  muted: string[];
  notifications: {
    id: string;
    kind: NotificationKind;
    fromHandles: string[];
    appId: string | null;
    at: string;
    read: boolean;
  }[];
  invite: { code: string; joined: number };
  invitedBy: string | null;
}

export interface ReportRecord extends Omit<Report, 'about' | 'item'> {
  aboutHandle: string;
  itemId: string | null;
}
