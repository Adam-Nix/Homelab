import { type QueryKey, infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import type { ApiClient, ApiResult } from './client';
import type { Input } from './contract/endpoints';
import { ApiError, OfflineError } from './errors';

/** The server passes its own client; the browser passes `browserApi`. */
export type GetApi = () => ApiClient | Promise<ApiClient>;

/** Keys start with the kind of data, then what narrows it down. */
export const keys = {
  session: ['session'],
  apps: (query: Input<'listApps'>['query']) => ['apps', query ?? {}],
  app: (slug: string) => ['app', slug],
  explore: (query: Input<'exploreRacks'>['query']) => ['explore', query ?? {}],
  rack: (handle: string) => ['rack', handle],
  compare: (a: string, b: string) => ['compare', a, b],
  myRack: ['me', 'rack'],
  wants: ['me', 'wants'],
  following: ['me', 'following'],
  roundup: ['me', 'roundup'],
  notifications: ['me', 'notifications'],
  settings: ['me', 'settings'],
  hidden: ['me', 'hidden'],
  invite: ['me', 'invite'],
  invitePreview: (code: string) => ['invite', code],
  reports: ['moderation', 'reports'],
} as const satisfies Record<string, QueryKey | ((...args: never[]) => QueryKey)>;

const one = <T>(
  getApi: GetApi,
  queryKey: QueryKey,
  read: (api: ApiClient, signal: AbortSignal) => Promise<ApiResult<T>>,
) => queryOptions({ queryKey, queryFn: async ({ signal }) => read(await getApi(), signal) });

export const queries = {
  session: (api: GetApi) => ({
    ...one(api, keys.session, (c, signal) => c.getSession({}, { signal })),
    // Someone may have signed in or out in another tab.
    refetchOnWindowFocus: true,
  }),
  app: (api: GetApi, slug: string) =>
    one(api, keys.app(slug), (c, signal) => c.getApp({ params: { slug } }, { signal })),
  apps: (api: GetApi, query: NonNullable<Input<'listApps'>['query']>) =>
    one(api, keys.apps(query), (c, signal) => c.listApps({ query }, { signal })),
  rack: (api: GetApi, handle: string, key?: string) =>
    one(api, keys.rack(handle), (c, signal) =>
      c.getRack({ params: { handle }, query: key ? { key } : {} }, { signal }),
    ),
  compare: (api: GetApi, a: string, b: string) =>
    one(api, keys.compare(a, b), (c, signal) =>
      c.compareRacks({ params: { handle: a, other: b } }, { signal }),
    ),
  myRack: (api: GetApi) => one(api, keys.myRack, (c, signal) => c.getMyRack({}, { signal })),
  wants: (api: GetApi) => one(api, keys.wants, (c, signal) => c.listWants({}, { signal })),
  following: (api: GetApi) => one(api, keys.following, (c, signal) => c.getFollowing({}, { signal })),
  roundup: (api: GetApi) => one(api, keys.roundup, (c, signal) => c.getRoundup({}, { signal })),
  settings: (api: GetApi) => one(api, keys.settings, (c, signal) => c.getSettings({}, { signal })),
  hidden: (api: GetApi) => one(api, keys.hidden, (c, signal) => c.getHiddenPeople({}, { signal })),
  invite: (api: GetApi) => one(api, keys.invite, (c, signal) => c.getInvite({}, { signal })),
  invitePreview: (api: GetApi, code: string) =>
    one(api, keys.invitePreview(code), (c, signal) => c.previewInvite({ params: { code } }, { signal })),
};

export const lists = {
  explore: (api: GetApi, query: NonNullable<Input<'exploreRacks'>['query']>) =>
    infiniteQueryOptions({
      queryKey: keys.explore(query),
      queryFn: async ({ pageParam, signal }) =>
        (await api()).exploreRacks({ query: { ...query, cursor: pageParam } }, { signal }),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (last) => last.data.nextCursor ?? undefined,
    }),
  notifications: (api: GetApi) =>
    infiniteQueryOptions({
      queryKey: keys.notifications,
      queryFn: async ({ pageParam, signal }) =>
        (await api()).listNotifications({ query: { cursor: pageParam } }, { signal }),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (last) => last.data.nextCursor ?? undefined,
    }),
  reports: (api: GetApi) =>
    infiniteQueryOptions({
      queryKey: keys.reports,
      queryFn: async ({ pageParam, signal }) =>
        (await api()).listReports({ query: { cursor: pageParam } }, { signal }),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (last) => last.data.nextCursor ?? undefined,
    }),
};

/** Trying again helps with a lost connection or a stumble, never with a refusal. */
export function shouldRetry(failures: number, error: Error) {
  if (failures >= 2) return false;
  if (error instanceof ApiError) return error.status >= 500;
  // A browser that knows it has no connection is not going to find one in three seconds.
  // Node has a `navigator` too, which says nothing either way.
  const offline = typeof navigator !== 'undefined' && 'onLine' in navigator && !navigator.onLine;
  return error instanceof OfflineError && !offline;
}
