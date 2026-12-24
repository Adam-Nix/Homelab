import { type GetApi, queries } from '~/api/queries';

/** Apps someone who stopped them is likely to have said something about. */
export const gaveUpSlugs = ['nextcloud', 'plex', 'watchtower'] as const;
export const exampleHandle = 'ada';

/** The apps a new practice rack starts with. */
export const starterSlugs = ['jellyfin', 'home-assistant', 'pi-hole'];

/** The apps offered as one-press buttons. */
export const commonSlugs = [
  'immich',
  'vaultwarden',
  'nextcloud',
  'adguard-home',
  'uptime-kuma',
  'paperless-ngx',
  'plex',
  'syncthing',
];

const names: Record<string, string> = {
  jellyfin: 'Jellyfin',
  'home-assistant': 'Home Assistant',
  'pi-hole': 'Pi-hole',
  immich: 'Immich',
  vaultwarden: 'Vaultwarden',
  nextcloud: 'Nextcloud',
  'adguard-home': 'AdGuard Home',
  'uptime-kuma': 'Uptime Kuma',
  'paperless-ngx': 'Paperless-ngx',
  plex: 'Plex',
  syncthing: 'Syncthing',
};

/** One small search for each app the page needs, so the catalogue is never downloaded for it. */
const appBuilds = [...starterSlugs, ...commonSlugs].map(
  (slug) => (api: GetApi) => queries.apps(api, { q: names[slug], limit: 10 }),
);

export const homeQueries = {
  apps: (api: GetApi) => appBuilds.map((build) => build(api)),
  gaveUp: (api: GetApi) => gaveUpSlugs.map((slug) => queries.app(api, slug)),
  example: (api: GetApi) => queries.rack(api, exampleHandle),
};

/** One builder for each query, so the server can load them one at a time. */
export const homeBuilds = [
  ...appBuilds,
  ...gaveUpSlugs.map((slug) => (api: GetApi) => queries.app(api, slug)),
  homeQueries.example,
];
