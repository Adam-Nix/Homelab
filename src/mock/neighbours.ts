import { createRandom } from '~/rules/random';
import type { PersonSeed } from './records';

/**
 * More made-up people, with plain racks and nothing to say. Trends need at
 * least twenty people behind them, so without a crowd like this the pages about
 * what people gave up on would have nothing to show.
 */
const names =
  'Aine,Anders,Beatriz,Callum,Chidi,Clara,Dagny,Dario,Declan,Edda,Emil,Esra,Farid,Femke,Finn,Gita,Goran,Hedda,Henrik,Ilse,Imran,Ingrid,Jarek,Joanna,Kaito,Keira,Kofi,Lars,Layla,Linnea,Lucia,Magnus,Malik,Marek,Mei,Milan,Mina,Nerys,Niamh,Njal,Nuala,Olek,Orla,Pavel,Petra,Rafael,Rohan,Rosa,Ruben,Sanna,Selma,Sergio,Signe,Stefan,Talia,Theo,Uma,Vera,Wim,Yara,Yannick,Zofia'.split(
    ',',
  );

/** How many in a hundred of them run each app. Anything missing here stays rare. */
const running: Record<string, number> = {
  jellyfin: 55,
  'home-assistant': 50,
  'adguard-home': 45,
  immich: 45,
  vaultwarden: 40,
  'uptime-kuma': 38,
  'paperless-ngx': 32,
  syncthing: 30,
  tailscale: 26,
  caddy: 18,
  sonarr: 18,
  radarr: 18,
  audiobookshelf: 16,
  grafana: 15,
  forgejo: 12,
  freshrss: 12,
  kopia: 12,
  mealie: 12,
  homepage: 10,
  zigbee2mqtt: 10,
  frigate: 7,
  navidrome: 7,
  ntfy: 7,
  'actual-budget': 6,
  'node-red': 6,
};

type Stop = Pick<PersonSeed['stopped'][number], 'app' | 'reason' | 'movedTo'>;

/** What they gave up on. Each person has at most one entry from each row. */
const stopping: { app: string; share: number; stories: Omit<Stop, 'app'>[] }[] = [
  {
    app: 'nextcloud',
    share: 45,
    stories: [
      { reason: 'too-much-upkeep', movedTo: 'syncthing' },
      { reason: 'too-heavy', movedTo: 'syncthing' },
      { reason: 'too-much-upkeep', movedTo: 'immich' },
      { reason: 'not-needed' },
      { reason: null, movedTo: 'syncthing' },
    ],
  },
  {
    app: 'plex',
    share: 42,
    stories: [
      { reason: 'found-better', movedTo: 'jellyfin' },
      { reason: 'found-better', movedTo: 'jellyfin' },
      { reason: 'too-hard-for-household', movedTo: 'jellyfin' },
      { reason: 'other' },
    ],
  },
  {
    app: 'pi-hole',
    share: 40,
    stories: [
      { reason: 'found-better', movedTo: 'adguard-home' },
      { reason: 'unreliable', movedTo: 'adguard-home' },
      { reason: 'too-hard-for-household' },
    ],
  },
  {
    app: 'watchtower',
    share: 38,
    stories: [{ reason: 'unreliable' }, { reason: 'security-worry' }, { reason: 'not-needed' }],
  },
  {
    app: 'duplicati',
    share: 14,
    stories: [{ reason: 'unreliable', movedTo: 'kopia' }, { reason: 'too-much-upkeep' }],
  },
];

const finishes = ['charcoal', 'charcoal', 'beige'] as const;
const machines: PersonSeed['hardware'] = [
  { kind: 'mini-pc', system: 'proxmox', memoryGb: 16, storageTb: 2 },
  { kind: 'mini-pc', system: 'debian', memoryGb: 8, storageTb: 1 },
  { kind: 'raspberry-pi', system: 'raspberry-pi-os', memoryGb: 8, storageTb: null },
  { kind: 'old-desktop', system: 'ubuntu', memoryGb: 16, storageTb: 4 },
  { kind: 'nas', system: 'synology', memoryGb: 4, storageTb: 8 },
  { kind: 'nas', system: 'truenas', memoryGb: 32, storageTb: 24 },
  { kind: 'tower-server', system: 'unraid', memoryGb: 32, storageTb: 20 },
];

const random = createRandom(4_711);
const chance = (inHundred: number) => random() * 100 < inHundred;
const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));

function pick<T>(from: readonly T[]): T {
  const one = from[Math.floor(random() * from.length)];
  if (one === undefined) throw new Error('There is nothing to pick from.');
  return one;
}

function neighbour(displayName: string): PersonSeed {
  const joinedDaysAgo = between(60, 900);
  const stopped = stopping
    .filter(({ share }) => chance(share))
    .map(({ app, stories }) => ({ app, daysAgo: between(1, joinedDaysAgo), ...pick(stories) }));
  // Whatever they moved to has to be in the rack.
  const moved = stopped.flatMap(({ movedTo }) => movedTo ?? []);
  const apps = Object.entries(running).flatMap(([app, share]) =>
    moved.includes(app) || chance(share) ? [app] : [],
  );
  const rack = apps
    .map((app) => ({ app, place: random() }))
    .sort((a, b) => a.place - b.place)
    .map(({ app }, index) => (index === 0 && chance(20) ? { app, addedDaysAgo: between(0, 6) } : app));
  return {
    handle: displayName.toLowerCase(),
    displayName,
    bio: '',
    joinedDaysAgo,
    visibility: 'public',
    finish: pick(finishes),
    hardware: [pick(machines)],
    apps: rack,
    stopped,
    follows: [],
    followsApps: [],
  };
}

export const neighbours: PersonSeed[] = names.map(neighbour);
