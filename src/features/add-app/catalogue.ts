import { queryOptions, useQuery } from '@tanstack/react-query';
import { browserApi } from '~/api/browser-client';
import type { CatalogueApp } from '~/api/contract/catalogue';

/**
 * The whole catalogue, a page at a time. Matching a compose file happens on this
 * device against this list, so that no image name is ever sent anywhere.
 */
export const wholeCatalogue = queryOptions({
  queryKey: ['apps', 'all'],
  queryFn: async ({ signal }) => {
    const api = await browserApi();
    const apps: CatalogueApp[] = [];
    let cursor: string | undefined;
    do {
      const { data } = await api.listApps({ query: { cursor, limit: 60 } }, { signal });
      apps.push(...data.items);
      cursor = data.nextCursor ?? undefined;
    } while (cursor);
    return apps;
  },
});

export const useCatalogue = () => useQuery(wholeCatalogue);

/** The catalogue entry without the parts only matching needs. */
export function appRefOf({ images: _, ...app }: CatalogueApp) {
  return app;
}
