import * as z from 'zod/mini';
import * as account from './account';
import * as catalogue from './catalogue';
import { Empty, Handle, Id, PageQuery, Slug } from './primitives';
import * as racks from './racks';

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface Endpoint {
  method: Method;
  /** Path below `/v1`, with `:name` parameters. */
  path: string;
  params?: z.ZodMiniObject;
  query?: z.ZodMiniObject;
  body?: z.ZodMiniObject;
  response: z.ZodMiniType;
  /** Needs `If-Match` with the rack's current ETag. */
  ifMatch?: true;
  /** Needs `Idempotency-Key`, so a repeat after a lost reply is harmless. */
  idempotent?: true;
}

const byHandle = z.object({ handle: Handle });
const byId = z.object({ id: Id });
const bySlug = z.object({ slug: Slug });

/**
 * Every call the front end can make. The HTTP client, the mock service, the
 * TypeScript types and the OpenAPI file are all derived from this table.
 */
export const endpoints = {
  // Session and sign-in
  getSession: { method: 'GET', path: '/session', response: account.Session },
  signOut: { method: 'DELETE', path: '/session', response: Empty },
  checkHandle: { method: 'GET', path: '/handles/:handle', params: byHandle, response: account.HandleCheck },
  passkeyRegisterOptions: {
    method: 'POST',
    path: '/auth/passkeys/register/options',
    body: account.RegisterOptionsInput,
    response: account.PasskeyOptions,
  },
  passkeyRegister: {
    method: 'POST',
    path: '/auth/passkeys/register',
    body: account.RegisterPasskey,
    response: account.SignedIn,
  },
  passkeySignInOptions: {
    method: 'POST',
    path: '/auth/passkeys/sign-in/options',
    response: account.PasskeyOptions,
  },
  passkeySignIn: {
    method: 'POST',
    path: '/auth/passkeys/sign-in',
    body: account.PasskeyAnswer,
    response: account.SignedIn,
  },
  sendEmailLink: {
    method: 'POST',
    path: '/auth/email-links',
    body: account.EmailLinkInput,
    response: account.EmailLinkSent,
  },
  lookAtEmailLink: {
    method: 'POST',
    path: '/auth/email-links/look',
    body: account.EmailLinkAnswer,
    response: account.EmailLinkFor,
  },
  openEmailLink: {
    method: 'POST',
    path: '/auth/email-links/use',
    body: account.EmailLinkAnswer,
    response: account.SignedIn,
  },

  // Catalogue
  listApps: { method: 'GET', path: '/apps', query: catalogue.AppsQuery, response: catalogue.AppsPage },
  getApp: { method: 'GET', path: '/apps/:slug', params: bySlug, response: catalogue.AppPage },

  // Racks
  exploreRacks: { method: 'GET', path: '/racks', query: racks.ExploreQuery, response: racks.RackSummaryPage },
  getRack: {
    method: 'GET',
    path: '/racks/:handle',
    params: byHandle,
    query: z.object({ key: z.optional(z.string().check(z.maxLength(100))) }),
    response: racks.Rack,
  },
  compareRacks: {
    method: 'GET',
    path: '/racks/:handle/compare/:other',
    params: z.object({ handle: Handle, other: Handle }),
    response: racks.Comparison,
  },

  // Your rack
  getMyRack: { method: 'GET', path: '/me/rack', response: racks.MyRack },
  editRack: {
    method: 'PATCH',
    path: '/me/rack',
    body: racks.EditRack,
    response: racks.MyRack,
    ifMatch: true,
  },
  resetLinkKey: { method: 'POST', path: '/me/rack/link-key', response: racks.MyRack, ifMatch: true },
  addItem: {
    method: 'POST',
    path: '/me/rack/items',
    body: racks.AddItem,
    response: racks.MyRack,
    ifMatch: true,
    idempotent: true,
  },
  importItems: {
    method: 'POST',
    path: '/me/rack/imports',
    body: racks.ImportItems,
    response: racks.MyRack,
    ifMatch: true,
    idempotent: true,
  },
  editItem: {
    method: 'PATCH',
    path: '/me/rack/items/:id',
    params: byId,
    body: racks.EditItem,
    response: racks.MyRack,
    ifMatch: true,
  },
  /** Takes the app out at once. The reason is asked for afterwards. */
  removeItem: {
    method: 'DELETE',
    path: '/me/rack/items/:id',
    params: byId,
    response: racks.MyRack,
    ifMatch: true,
  },
  reorderItems: {
    method: 'PUT',
    path: '/me/rack/order',
    body: racks.ReorderItems,
    response: racks.MyRack,
    ifMatch: true,
  },
  placeItems: {
    method: 'PATCH',
    path: '/me/rack/places',
    body: racks.PlaceItems,
    response: racks.MyRack,
    ifMatch: true,
  },
  editStopped: {
    method: 'PATCH',
    path: '/me/rack/stopped/:id',
    params: byId,
    body: racks.EditStopped,
    response: racks.MyRack,
    ifMatch: true,
  },
  /** Undo: puts the app back where it was. */
  restoreStopped: {
    method: 'POST',
    path: '/me/rack/stopped/:id/restore',
    params: byId,
    response: racks.MyRack,
    ifMatch: true,
  },
  deleteStopped: {
    method: 'DELETE',
    path: '/me/rack/stopped/:id',
    params: byId,
    response: racks.MyRack,
    ifMatch: true,
  },

  // Want to try
  listWants: { method: 'GET', path: '/me/wants', response: account.Wants },
  addWant: {
    method: 'POST',
    path: '/me/wants',
    body: account.AddWant,
    response: account.Wants,
    idempotent: true,
  },
  removeWant: { method: 'DELETE', path: '/me/wants/:id', params: byId, response: account.Wants },
  installWant: {
    method: 'POST',
    path: '/me/wants/:id/install',
    params: byId,
    response: racks.MyRack,
    idempotent: true,
  },

  // Following
  getFollowing: { method: 'GET', path: '/me/following', response: account.Following },
  followPerson: {
    method: 'PUT',
    path: '/me/following/people/:handle',
    params: byHandle,
    response: account.Following,
  },
  unfollowPerson: {
    method: 'DELETE',
    path: '/me/following/people/:handle',
    params: byHandle,
    response: account.Following,
  },
  followApp: { method: 'PUT', path: '/me/following/apps/:slug', params: bySlug, response: account.Following },
  unfollowApp: {
    method: 'DELETE',
    path: '/me/following/apps/:slug',
    params: bySlug,
    response: account.Following,
  },

  // Roundup and notifications
  getRoundup: { method: 'GET', path: '/me/roundup', response: account.Roundup },
  listNotifications: {
    method: 'GET',
    path: '/me/notifications',
    query: PageQuery,
    response: account.NotificationsPage,
  },
  markNotificationsRead: {
    method: 'POST',
    path: '/me/notifications/read',
    body: account.MarkRead,
    response: Empty,
  },

  // Account
  getSettings: { method: 'GET', path: '/me/settings', response: account.Settings },
  editSettings: {
    method: 'PATCH',
    path: '/me/settings',
    body: account.EditSettings,
    response: account.Settings,
  },
  getHiddenPeople: { method: 'GET', path: '/me/hidden', response: account.HiddenPeople },
  blockPerson: {
    method: 'PUT',
    path: '/me/hidden/blocked/:handle',
    params: byHandle,
    response: account.HiddenPeople,
  },
  unblockPerson: {
    method: 'DELETE',
    path: '/me/hidden/blocked/:handle',
    params: byHandle,
    response: account.HiddenPeople,
  },
  mutePerson: {
    method: 'PUT',
    path: '/me/hidden/muted/:handle',
    params: byHandle,
    response: account.HiddenPeople,
  },
  unmutePerson: {
    method: 'DELETE',
    path: '/me/hidden/muted/:handle',
    params: byHandle,
    response: account.HiddenPeople,
  },
  signOutElsewhere: { method: 'POST', path: '/me/sign-out-elsewhere', response: account.Settings },
  exportAccount: { method: 'GET', path: '/me/export', response: account.AccountExport },
  deleteAccount: { method: 'DELETE', path: '/me', body: account.DeleteAccount, response: Empty },

  // Invites
  getInvite: { method: 'GET', path: '/me/invite', response: account.Invite },
  previewInvite: {
    method: 'GET',
    path: '/invites/:code',
    params: z.object({ code: z.string().check(z.regex(/^[A-Z0-9]{4,16}$/)) }),
    response: account.InvitePreview,
  },

  // Push
  getPushKey: { method: 'GET', path: '/push/key', response: account.PushKey },
  subscribePush: {
    method: 'POST',
    path: '/me/push-subscriptions',
    body: account.PushSubscriptionInput,
    response: account.PushSubscriptionRef,
    idempotent: true,
  },
  unsubscribePush: {
    method: 'DELETE',
    path: '/me/push-subscriptions/:id',
    params: byId,
    response: Empty,
  },

  // Moderation
  createReport: {
    method: 'POST',
    path: '/reports',
    body: account.ReportInput,
    response: Empty,
    idempotent: true,
  },
  listReports: {
    method: 'GET',
    path: '/moderation/reports',
    query: PageQuery,
    response: account.ReportsPage,
  },
  decideReport: {
    method: 'POST',
    path: '/moderation/reports/:id/decision',
    params: byId,
    body: account.ReportDecision,
    response: account.Report,
  },
} as const satisfies Record<string, Endpoint>;

export type Endpoints = typeof endpoints;
export type OperationId = keyof Endpoints;

type Part<E, K extends string> =
  E extends Record<K, infer S extends z.ZodMiniType> ? Record<K, z.input<S>> : unknown;
type NeedsMatch<E> = E extends { ifMatch: true } ? { ifMatch: string } : unknown;
type QueryPart<E> = E extends { query: infer S extends z.ZodMiniType } ? { query?: z.input<S> } : unknown;

export type Input<K extends OperationId> = Part<Endpoints[K], 'params'> &
  Part<Endpoints[K], 'body'> &
  QueryPart<Endpoints[K]> &
  NeedsMatch<Endpoints[K]>;
export type Output<K extends OperationId> = z.output<Endpoints[K]['response']>;
