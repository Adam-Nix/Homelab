import { queryOptions } from '@tanstack/react-query';
import type { CatalogueApp } from '~/api/contract/catalogue';
import { type GetApi, keys, lists, queries } from '~/api/queries';
import { type Filters } from './filters';

/** Every app in the catalogue, for the "runs this app" filter. The service sends them in pages. */
export const allApps = (api: GetApi) =>
  queryOptions({
    queryKey: ['apps', 'all'],
    staleTime: 5 * 60_000,
    queryFn: async ({ signal }) => {
      const client = await api();
      const apps: CatalogueApp[] = [];
      let cursor: string | undefined;
      do {
        const { data } = await client.listApps({ query: { limit: 60, cursor } }, { signal });
        apps.push(...data.items);
        cursor = data.nextCursor ?? undefined;
      } while (cursor);
      return apps;
    },
  });

export const matchingApps = (api: GetApi, filters: Filters) => queries.apps(api, { q: filters.q, limit: 8 });

/** Where the list starts, when the address names a page further on. */
export function readCursor(search: URLSearchParams) {
  const cursor = search.get('cursor');
  return cursor && cursor.length <= 200 ? cursor : undefined;
}

/** The racks for these filters, from the first page or from the one the address names. */
export const exploreList = (api: GetApi, filters: Filters, cursor?: string) => ({
  ...lists.explore(api, filters),
  ...(cursor && {
    queryKey: keys.explore({ ...filters, cursor }),
    initialPageParam: cursor,
  }),
});
