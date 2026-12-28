import * as z from 'zod/mini';
import { AppRef, Caution, Category, StopReason } from './catalogue';
import {
  AppName,
  Bio,
  Count,
  DisplayName,
  Handle,
  Id,
  Note,
  PageQuery,
  Slug,
  Timestamp,
  pageOf,
} from './primitives';

export const Visibility = z.enum(['public', 'link', 'private']);
export type Visibility = z.infer<typeof Visibility>;

export const Finish = z.enum(['charcoal', 'beige', 'blueprint', 'oxide']);
export type Finish = z.infer<typeof Finish>;

export const HardwareKind = z.enum([
  'raspberry-pi',
  'mini-pc',
  'old-desktop',
  'nas',
  'tower-server',
  'rack-server',
  'laptop',
]);
export type HardwareKind = z.infer<typeof HardwareKind>;

export const HostSystem = z.enum([
  'truenas',
  'proxmox',
  'unraid',
  'debian',
  'ubuntu',
  'raspberry-pi-os',
  'nixos',
  'synology',
  'openmediavault',
  'other',
]);
export type HostSystem = z.infer<typeof HostSystem>;

export const Hardware = z.object({
  id: Id,
  kind: HardwareKind,
  system: HostSystem,
  memoryGb: z.nullable(z.int().check(z.minimum(1), z.maximum(4096))),
  storageTb: z.nullable(z.number().check(z.minimum(0), z.maximum(10000))),
  /** What its owner calls it, if anything. */
  name: z.optional(AppName),
});
export type Hardware = z.infer<typeof Hardware>;
/**
 * A machine keeps its id for as long as it is sent back with it, and the apps on it stay on it. A new
 * one may bring an id of its own, so that apps can be put on it before the service has heard of it.
 */
export const HardwareInput = z.extend(Hardware, {
  id: z.optional(z.string().check(z.regex(/^[\w-]{1,64}$/))),
});
export type HardwareInput = z.infer<typeof HardwareInput>;

/** Small is 1 to 5 apps, medium 6 to 15, large 16 or more. */
export const SetupSize = z.enum(['small', 'medium', 'large']);
export type SetupSize = z.infer<typeof SetupSize>;

export const PersonRef = z.object({
  handle: Handle,
  displayName: DisplayName,
  /** True for the made-up people the mock service ships with. */
  sample: z.boolean(),
});
export type PersonRef = z.infer<typeof PersonRef>;

export const RackItem = z.object({
  id: Id,
  app: AppRef,
  note: Note,
  addedAt: Timestamp,
  /** Whose rack the idea came from. */
  creditedTo: z.nullable(PersonRef),
  /**
   * The machine it runs on, by its id in `hardware`. One that is not in there was taken off the list:
   * read that as null. Optional, so that copies saved before there was such a field are still read.
   */
  hostId: z.optional(z.nullable(Id)),
});
export type RackItem = z.infer<typeof RackItem>;

export const StoppedItem = z.object({
  id: Id,
  app: AppRef,
  reason: z.nullable(StopReason),
  note: Note,
  movedTo: z.nullable(AppRef),
  stoppedAt: Timestamp,
});
export type StoppedItem = z.infer<typeof StoppedItem>;

export const Change = z.object({
  id: Id,
  kind: z.enum(['added', 'stopped', 'hardware']),
  app: z.nullable(AppRef),
  at: Timestamp,
});
export type Change = z.infer<typeof Change>;

export const Rack = z.object({
  owner: z.extend(PersonRef, { bio: Bio, joinedAt: Timestamp }),
  visibility: Visibility,
  finish: Finish,
  hardware: z.array(Hardware),
  /** Top of the rack first. */
  items: z.array(RackItem),
  stopped: z.array(StoppedItem),
  /** Newest first, at most twelve. */
  changes: z.array(Change),
  followers: Count,
  updatedAt: Timestamp,
  /**
   * A moderator has hidden this rack. Sent to its owner and to nobody else. Optional, so that
   * copies saved before there was such a field are still read.
   */
  hidden: z.optional(z.boolean()),
  viewer: z.object({
    isOwner: z.boolean(),
    isFollowing: z.boolean(),
    isMuted: z.boolean(),
    isBlocked: z.boolean(),
    /** IDs of apps the viewer already saved or runs. */
    wantedAppIds: z.array(Id),
    ownAppIds: z.array(Id),
  }),
});
export type Rack = z.infer<typeof Rack>;

/** The owner's copy also carries the secret part of a link-only address. */
export const MyRack = z.extend(Rack, { linkKey: z.string() });
export type MyRack = z.infer<typeof MyRack>;

export const RackSummary = z.object({
  owner: PersonRef,
  bio: Bio,
  finish: Finish,
  hardware: z.array(Hardware),
  appCount: Count,
  size: SetupSize,
  /** The first few apps from the top, enough to draw a small rack. */
  topApps: z.array(AppRef),
  sharedWithYou: Count,
  updatedAt: Timestamp,
});
export type RackSummary = z.infer<typeof RackSummary>;

export const ExploreQuery = z.extend(PageQuery, {
  q: z.optional(z.string().check(z.maxLength(80))),
  app: z.optional(Slug),
  hardware: z.optional(HardwareKind),
  size: z.optional(SetupSize),
  purpose: z.optional(Category),
});
export type ExploreQuery = z.infer<typeof ExploreQuery>;
export const RackSummaryPage = pageOf(RackSummary);

export const Comparison = z.object({
  a: RackSummary,
  b: RackSummary,
  shared: z.array(AppRef),
  onlyA: z.array(AppRef),
  onlyB: z.array(AppRef),
  /** What each might try, taken from the other's rack. */
  suggestions: z.object({ forA: z.array(AppRef), forB: z.array(AppRef) }),
});
export type Comparison = z.infer<typeof Comparison>;

/**
 * Free text can trip the privacy guard. The server answers 422 with type
 * `/problems/looks-private` unless this is true. It never lets a likely
 * key or password through, whatever this says.
 */
export const Accept = { acceptPrivacyWarning: z.optional(z.boolean()) };

export const CustomApp = z.object({
  name: AppName,
  category: Category,
  summary: z.optional(z.string().check(z.trim(), z.maxLength(160))),
  caution: z.optional(z.nullable(Caution)),
});
export type CustomApp = z.infer<typeof CustomApp>;

export const AddItem = z.object({
  /** Exactly one of appId and custom. */
  appId: z.optional(Id),
  custom: z.optional(CustomApp),
  note: z.optional(Note),
  creditedTo: z.optional(Handle),
  /** One of your machines. An id that is not one of them is left out. */
  hostId: z.optional(Id),
  ...Accept,
});
export type AddItem = z.infer<typeof AddItem>;
export const ImportItems = z.object({
  items: z.array(AddItem).check(z.minLength(1), z.maxLength(200)),
});
export const EditItem = z.object({ note: Note, ...Accept });
export const ReorderItems = z.object({ itemIds: z.array(Id).check(z.maxLength(500)) });
/** Which machine each of these apps runs on. The other apps stay where they are. */
export const PlaceItems = z.object({
  places: z.array(z.object({ itemId: Id, hostId: z.nullable(Id) })).check(z.minLength(1), z.maxLength(500)),
});
export type PlaceItems = z.infer<typeof PlaceItems>;
export const EditRack = z.object({
  visibility: z.optional(Visibility),
  finish: z.optional(Finish),
  hardware: z.optional(z.array(HardwareInput).check(z.maxLength(12))),
  /** About the names of machines. */
  ...Accept,
});
export type EditRack = z.infer<typeof EditRack>;
export const EditStopped = z.object({
  reason: z.nullable(StopReason),
  note: z.optional(Note),
  movedToAppId: z.optional(z.nullable(Id)),
  ...Accept,
});
export type EditStopped = z.infer<typeof EditStopped>;
