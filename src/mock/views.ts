import type { AppRef } from '~/api/contract/catalogue';
import type {
  Change,
  MyRack,
  PersonRef,
  Rack,
  RackItem,
  RackSummary,
  StoppedItem,
} from '~/api/contract/racks';
import { isListed } from './access';
import { sizeOf } from './figures';
import { badRequest, notFound } from './problems';
import type { ItemRecord, PersonRecord, StoppedRecord } from './records';
import { store } from './store';

export const personRef = ({ handle, displayName, sample }: PersonRecord): PersonRef => ({
  handle,
  displayName,
  sample,
});

export const refsFor = (handles: string[]): PersonRef[] =>
  handles.flatMap((handle) => {
    const person = store().people.get(handle);
    return person ? [personRef(person)] : [];
  });

export function appById(id: string): AppRef {
  const app = store().apps.get(id);
  if (!app) throw notFound();
  return app;
}

export const appIds = (person: PersonRecord) => new Set(person.rack.items.map((item) => item.app.id));

/** A credit is shown only while the credited rack is one the viewer could find. */
function creditFor(
  handle: string | null,
  viewer: PersonRecord | null,
  owner: PersonRecord,
): PersonRef | null {
  const credited = handle ? store().people.get(handle) : undefined;
  if (!credited) return null;
  const known = viewer?.handle === credited.handle || viewer?.handle === owner.handle;
  const blocked = viewer !== null && credited.blocked.includes(viewer.handle);
  return !blocked && (known || isListed(credited)) ? personRef(credited) : null;
}

const itemView = (item: ItemRecord, viewer: PersonRecord | null, owner: PersonRecord): RackItem => ({
  id: item.id,
  app: item.app,
  note: item.note,
  addedAt: item.addedAt,
  creditedTo: creditFor(item.creditedTo, viewer, owner),
});

const stoppedView = (stopped: StoppedRecord): StoppedItem => ({
  id: stopped.id,
  app: stopped.app,
  reason: stopped.reason,
  note: stopped.note,
  movedTo: stopped.movedToAppId ? (store().apps.get(stopped.movedToAppId) ?? null) : null,
  stoppedAt: stopped.stoppedAt,
});

/** Newest first, at most twelve. */
export function changesOf(person: PersonRecord): Change[] {
  const changes: Change[] = [
    ...person.rack.items.map((item) => ({
      id: `added-${item.id}`,
      kind: 'added' as const,
      app: item.app,
      at: item.addedAt,
    })),
    ...person.rack.stopped.map((item) => ({
      id: `stopped-${item.id}`,
      kind: 'stopped' as const,
      app: item.app,
      at: item.stoppedAt,
    })),
    ...(store().hardwareChanges.get(person.handle) ?? []).map((change) => ({
      id: change.id,
      kind: 'hardware' as const,
      app: null,
      at: change.at,
    })),
  ];
  return changes.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12);
}

export const followerCount = (handle: string) =>
  [...store().people.values()].filter((person) => person.followsPeople.includes(handle)).length;

/** A rack as `viewer` sees it. The link key is not part of this. */
export function rackView(owner: PersonRecord, viewer: PersonRecord | null): Rack {
  const { rack } = owner;
  return {
    owner: { ...personRef(owner), bio: owner.bio, joinedAt: owner.joinedAt },
    visibility: rack.visibility,
    finish: rack.finish,
    hardware: rack.hardware,
    items: rack.items.map((item) => itemView(item, viewer, owner)),
    stopped: rack.stopped.map(stoppedView),
    changes: changesOf(owner),
    followers: followerCount(owner.handle),
    updatedAt: rack.updatedAt,
    viewer: {
      isOwner: viewer?.handle === owner.handle,
      isFollowing: viewer?.followsPeople.includes(owner.handle) ?? false,
      isMuted: viewer?.muted.includes(owner.handle) ?? false,
      isBlocked: viewer?.blocked.includes(owner.handle) ?? false,
      wantedAppIds: viewer?.wants.map((want) => want.appId) ?? [],
      ownAppIds: viewer?.rack.items.map((item) => item.app.id) ?? [],
    },
  };
}

/** The owner's own copy, with the secret part of a link-only address. */
export const myRackView = (owner: PersonRecord): MyRack => ({
  ...rackView(owner, owner),
  linkKey: owner.rack.linkKey,
});

export function summaryView(owner: PersonRecord, viewer: PersonRecord | null): RackSummary {
  const { rack } = owner;
  const mine = viewer ? appIds(viewer) : new Set<string>();
  return {
    owner: personRef(owner),
    bio: owner.bio,
    finish: rack.finish,
    hardware: rack.hardware,
    appCount: rack.items.length,
    size: sizeOf(rack.items.length),
    topApps: rack.items.slice(0, 6).map((item) => item.app),
    sharedWithYou:
      viewer && viewer.handle !== owner.handle
        ? rack.items.filter((item) => mine.has(item.app.id)).length
        : 0,
    updatedAt: rack.updatedAt,
  };
}

/** Lower-cases and strips accents, for searching. */
export const fold = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

export function paginate<T>(all: T[], query: { cursor?: string | undefined; limit?: number | undefined }) {
  const start = query.cursor === undefined ? 0 : offsetOf(query.cursor);
  const end = start + (query.limit ?? 20);
  return {
    items: all.slice(start, end),
    nextCursor: end < all.length ? Buffer.from(JSON.stringify({ o: end })).toString('base64url') : null,
  };
}

function offsetOf(cursor: string): number {
  try {
    const value: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (typeof value === 'object' && value !== null && 'o' in value) {
      const offset = value.o;
      if (typeof offset === 'number' && Number.isSafeInteger(offset) && offset >= 0) return offset;
    }
  } catch {
    // Falls through to the refusal below.
  }
  throw badRequest('cursor', 'Start again from the first page.');
}
