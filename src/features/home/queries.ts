import { type GetApi, queries } from '~/api/queries';

/** Apps someone who stopped them is likely to have said something about. */
export const gaveUpSlugs = ['nextcloud', 'plex', 'watchtower'] as const;
export const exampleHandle = 'ada';

export const homeQueries = {
  catalogue: (api: GetApi) => queries.apps(api, { limit: 60 }),
  gaveUp: (api: GetApi) => gaveUpSlugs.map((slug) => queries.app(api, slug)),
  example: (api: GetApi) => queries.rack(api, exampleHandle),
};

/** One builder for each query, so the server can load them one at a time. */
export const homeBuilds = [
  homeQueries.catalogue,
  ...gaveUpSlugs.map((slug) => (api: GetApi) => queries.app(api, slug)),
  homeQueries.example,
];
