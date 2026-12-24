import * as z from 'zod/mini';
import { AppName, Count, Figure, HttpsUrl, Id, PageQuery, Slug, pageOf } from './primitives';

export const Category = z.enum([
  'media',
  'photos',
  'files',
  'documents',
  'network',
  'smart-home',
  'cameras',
  'passwords',
  'remote-access',
  'monitoring',
  'dashboards',
  'development',
  'reading',
  'household',
  'backups',
  'automation',
  'other',
]);
export type Category = z.infer<typeof Category>;

/** Named after patch-cable colours; the design tokens decide the exact shade. */
export const Cable = z.enum([
  'red',
  'orange',
  'green',
  'teal',
  'blue',
  'pink',
  'brown',
  'grey',
  'white',
  'lime',
]);
export type Cable = z.infer<typeof Cable>;

/** Apps worth a gentle word before listing them in public. */
export const Caution = z.enum(['password-manager', 'remote-access']);

export const AppRef = z.object({
  id: Id,
  /** Null for an app someone typed in themselves: it has no page. */
  slug: z.nullable(Slug),
  name: AppName,
  summary: z.string().check(z.maxLength(160)),
  category: Category,
  cable: Cable,
  caution: z.nullable(Caution),
});
export type AppRef = z.infer<typeof AppRef>;

export const CatalogueApp = z.extend(AppRef, {
  slug: Slug,
  /** Container image names without registry host, tag or digest. */
  images: z.array(z.string()),
});
export type CatalogueApp = z.infer<typeof CatalogueApp>;

export const StopReason = z.enum([
  'too-much-upkeep',
  'too-heavy',
  'unreliable',
  'found-better',
  'not-needed',
  'too-hard-for-household',
  'security-worry',
  'other',
]);
export type StopReason = z.infer<typeof StopReason>;

const RelatedApp = z.object({ app: AppRef, racks: Count });
/** A list worked out from many racks, withheld when too few racks back it. */
const Related = z.discriminatedUnion('status', [
  z.object({ status: z.literal('ok'), basis: Count, items: z.array(RelatedApp) }),
  z.object({ status: z.literal('not-enough-data'), minimum: Count }),
]);
export type Related = z.infer<typeof Related>;

export const AppPage = z.object({
  app: CatalogueApp,
  description: z.string(),
  officialUrl: HttpsUrl,
  racks: Figure,
  oftenWith: Related,
  movedFrom: Related,
  movedTo: Related,
  stopReasons: z.discriminatedUnion('status', [
    z.object({
      status: z.literal('ok'),
      basis: Count,
      items: z.array(z.object({ reason: StopReason, people: Count })),
    }),
    z.object({ status: z.literal('not-enough-data'), minimum: Count }),
  ]),
  /** Notes from public racks: one person speaking, never a trend. */
  keepNotes: z.array(z.object({ handle: z.string(), displayName: z.string(), note: z.string() })),
  stopNotes: z.array(
    z.object({
      handle: z.string(),
      displayName: z.string(),
      note: z.string(),
      reason: z.nullable(StopReason),
    }),
  ),
  similar: z.array(AppRef),
  viewer: z.object({ isFollowing: z.boolean(), isWanted: z.boolean(), isInRack: z.boolean() }),
});
export type AppPage = z.infer<typeof AppPage>;

export const AppsQuery = z.extend(PageQuery, {
  q: z.optional(z.string().check(z.maxLength(80))),
  category: z.optional(Category),
});
export const AppsPage = pageOf(CatalogueApp);
