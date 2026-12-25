import * as z from 'zod/mini';
import { AppRef } from './catalogue';
import {
  Bio,
  Count,
  DisplayName,
  Email,
  Figure,
  Handle,
  HttpsUrl,
  Id,
  Note,
  Timestamp,
  pageOf,
} from './primitives';
import { Accept, Change, MyRack, PersonRef } from './racks';

export const Session = z.object({
  person: z.nullable(PersonRef),
  role: z.enum(['visitor', 'member', 'moderator']),
  /** Sent back in `X-CSRF-Token` on every request that changes something. */
  csrfToken: z.string(),
  unreadNotifications: Count,
});
export type Session = z.infer<typeof Session>;

/** WebAuthn's own JSON format, passed straight to the browser. */
const WebAuthnJson = z.record(z.string(), z.unknown());
export const PasskeyOptions = z.object({ challengeId: Id, publicKey: WebAuthnJson });
export const RegisterOptionsInput = z.object({ handle: Handle, displayName: DisplayName, ...Accept });
export const PasskeyAnswer = z.object({ challengeId: Id, credential: WebAuthnJson });
export const RegisterPasskey = z.extend(PasskeyAnswer, { inviteCode: z.optional(z.string()) });

export const EmailLinkInput = z.object({
  email: Email,
  /** Present when signing up, absent when signing in. */
  signUp: z.optional(
    z.object({ handle: Handle, displayName: DisplayName, inviteCode: z.optional(z.string()), ...Accept }),
  ),
  /** An internal path to open afterwards. The server checks it as well. */
  next: z.optional(z.string().check(z.maxLength(200))),
});
export type EmailLinkInput = z.infer<typeof EmailLinkInput>;
export const EmailLinkSent = z.object({
  expiresAt: Timestamp,
  /** False when the service has no mail server, so that whoever runs it has to hand out the link. */
  mailed: z.boolean(),
});
export const EmailLinkAnswer = z.object({ token: z.string().check(z.minLength(10), z.maxLength(200)) });
/** Whose account a link opens, so that nobody presses on into somebody else's. */
export const EmailLinkFor = z.object({ handle: Handle, isNew: z.boolean() });
export const SignedIn = z.object({ session: Session, next: z.string(), isNew: z.boolean() });
export const HandleCheck = z.object({ handle: Handle, available: z.boolean() });

export const Want = z.object({
  id: Id,
  app: AppRef,
  from: z.nullable(PersonRef),
  savedAt: Timestamp,
});
export type Want = z.infer<typeof Want>;
export const Wants = z.object({ items: z.array(Want) });
export const AddWant = z.object({ appId: Id, from: z.optional(Handle) });

export const Following = z.object({ people: z.array(PersonRef), apps: z.array(AppRef) });
export type Following = z.infer<typeof Following>;

const TrendItem = z.object({ app: AppRef, racks: Count });
const Trend = z.discriminatedUnion('status', [
  z.object({ status: z.literal('ok'), basis: Count, items: z.array(TrendItem) }),
  z.object({ status: z.literal('not-enough-data'), minimum: Count }),
]);
export const Roundup = z.object({
  weekStart: Timestamp,
  weekEnd: Timestamp,
  similarSetups: Figure,
  added: Trend,
  leaving: Trend,
  /** Apps you follow: how many racks took them in this week. */
  followedApps: z.array(z.object({ app: AppRef, addedBy: Figure })),
  people: z.array(z.object({ person: PersonRef, changes: z.array(Change) })),
});
export type Roundup = z.infer<typeof Roundup>;

/** Only things about you. A reply kind joins these if replies are ever built. */
export const NotificationKind = z.enum(['copied', 'followed', 'invite-used']);
export type NotificationKind = z.infer<typeof NotificationKind>;
export const Notification = z.object({
  id: Id,
  kind: NotificationKind,
  /** Newest first. One entry can cover several people doing the same thing. */
  people: z.array(PersonRef).check(z.minLength(1)),
  othersCount: Count,
  app: z.nullable(AppRef),
  at: Timestamp,
  read: z.boolean(),
});
export type Notification = z.infer<typeof Notification>;
export const NotificationsPage = pageOf(Notification);
export const MarkRead = z.object({ upTo: Timestamp });

export const Settings = z.object({
  handle: Handle,
  displayName: DisplayName,
  bio: Bio,
  email: z.nullable(Email),
  passkeys: Count,
  notifications: z.object({
    copied: z.boolean(),
    followed: z.boolean(),
    'invite-used': z.boolean(),
    weeklyRoundupEmail: z.boolean(),
    push: z.boolean(),
  }),
});
export type Settings = z.infer<typeof Settings>;
export const EditSettings = z.object({
  displayName: z.optional(DisplayName),
  bio: z.optional(Bio),
  notifications: z.optional(z.partial(Settings.shape.notifications)),
  ...Accept,
});
export type EditSettings = z.infer<typeof EditSettings>;

export const HiddenPeople = z.object({ blocked: z.array(PersonRef), muted: z.array(PersonRef) });
export type HiddenPeople = z.infer<typeof HiddenPeople>;

export const Invite = z.object({
  code: z.string(),
  /** People who joined with this code. Exact, never rounded up. */
  joined: Count,
  finishesUnlocked: z.boolean(),
});
export type Invite = z.infer<typeof Invite>;
export const InvitePreview = z.object({ code: z.string(), from: PersonRef });

export const AccountExport = z.object({
  exportedAt: Timestamp,
  settings: Settings,
  rack: MyRack,
  wants: z.array(Want),
  following: Following,
  hidden: HiddenPeople,
  notifications: z.array(Notification),
});
export const DeleteAccount = z.object({ confirmHandle: Handle });

export const PushKey = z.object({ publicKey: z.string() });
export const PushSubscriptionInput = z.object({
  endpoint: HttpsUrl,
  keys: z.object({ p256dh: z.string(), auth: z.string() }),
});
export const PushSubscriptionRef = z.object({ id: Id });

export const ReportReason = z.enum([
  'private-information',
  'abuse',
  'spam',
  'impersonation',
  'something-else',
]);
export type ReportReason = z.infer<typeof ReportReason>;
export const ReportInput = z.object({
  handle: Handle,
  itemId: z.optional(Id),
  /** The private link's key, when that is how the rack was seen. */
  key: z.optional(z.string().check(z.maxLength(100))),
  reason: ReportReason,
  detail: z.optional(Note),
});
export type ReportInput = z.infer<typeof ReportInput>;
export const Report = z.object({
  id: Id,
  about: PersonRef,
  /** The app whose note was reported. Null when the report is about the whole rack. */
  appName: z.nullable(z.string()),
  /** What `clear-note` would empty: the note, or the profile text. Null once the app has left the rack, or the rack is private. */
  /** Two notes when an app has been taken out: why it stopped, and the one it had. */
  text: z.nullable(z.string().check(z.maxLength(600))),
  reason: ReportReason,
  detail: Note,
  reportedAt: Timestamp,
  status: z.enum(['open', 'dismissed', 'actioned']),
});
export type Report = z.infer<typeof Report>;
export const ReportsPage = pageOf(Report);
export const ReportDecision = z.object({ action: z.enum(['dismiss', 'clear-note', 'hide-rack']) });
export type ReportDecision = z.infer<typeof ReportDecision>;
