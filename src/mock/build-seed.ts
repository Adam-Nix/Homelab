import type { AppRef } from '~/api/contract/catalogue';
import { catalogue } from '~/rules/catalogue';
import { addToNotifications } from '~/rules/group-notification';
import { neighbours } from './neighbours';
import { people } from './people';
import { code, createRandom } from '~/rules/random';
import type { ItemRecord, PersonRecord, PersonSeed, ReportRecord } from './records';
import type { CatalogueEntry, State } from './store';

export const DAY = 86_400_000;

export const defaultNotifications = (): PersonRecord['settings'] => ({
  copied: true,
  followed: true,
  'invite-used': true,
  weeklyRoundupEmail: false,
  push: false,
});

export const appRef = ({ id, slug, name, summary, category, cable, caution }: AppRef): AppRef => ({
  id,
  slug,
  name,
  summary,
  category,
  cable,
  caution,
});

const unlockableFinish = (seed: PersonSeed) => seed.finish === 'blueprint' || seed.finish === 'oxide';

export function buildSeed(now: number): State {
  const random = createRandom(20_240_817);
  const id = (prefix: string) => `${prefix}_${code(random, 12)}`;
  const ago = (days: number) => new Date(now - days * DAY).toISOString();
  const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));

  const entries: CatalogueEntry[] = catalogue.map((seed) => ({ ...seed, id: `app_${seed.slug}` }));
  const bySlug = new Map(entries.map((entry) => [entry.slug, entry]));
  const app = (slug: string): AppRef => {
    const entry = bySlug.get(slug);
    if (!entry) throw new Error(`The sample data names an app that is not in the catalogue: ${slug}`);
    return appRef(entry);
  };
  const moderator = people.find((seed) => seed.moderator);

  const records = new Map<string, PersonRecord>();
  for (const seed of [...people, ...neighbours]) {
    const items: ItemRecord[] = seed.apps.map((written) => {
      const entry = typeof written === 'string' ? { app: written } : written;
      return {
        id: id('itm'),
        app: app(entry.app),
        note: entry.note ?? '',
        addedAt: ago(entry.addedDaysAgo ?? between(8, Math.max(9, seed.joinedDaysAgo))),
        creditedTo: entry.creditedTo ?? null,
        hostId: null,
      };
    });
    const stopped = seed.stopped
      .map((entry) => {
        const stoppedAt = ago(entry.daysAgo);
        return {
          id: id('stp'),
          app: app(entry.app),
          reason: entry.reason,
          note: entry.note ?? '',
          movedToAppId: entry.movedTo ? app(entry.movedTo).id : null,
          stoppedAt,
          was: {
            index: 0,
            item: {
              id: id('itm'),
              app: app(entry.app),
              note: '',
              addedAt: ago(entry.daysAgo + 100),
              creditedTo: null,
              hostId: null,
            },
          },
        };
      })
      .sort((a, b) => b.stoppedAt.localeCompare(a.stoppedAt));
    const times = [...items.map((item) => item.addedAt), ...stopped.map((item) => item.stoppedAt)];

    records.set(seed.handle, {
      id: id('per'),
      handle: seed.handle,
      displayName: seed.displayName,
      bio: seed.bio,
      email: `${seed.handle}@example.test`,
      passkeyIds: [],
      joinedAt: ago(seed.joinedDaysAgo),
      sample: true,
      moderator: seed.moderator === true,
      settings: defaultNotifications(),
      rack: {
        visibility: seed.visibility,
        hiddenByModerator: false,
        finish: seed.finish,
        hardware: seed.hardware.map((hardware) => ({ ...hardware, id: id('hw') })),
        items,
        stopped,
        linkKey: code(random, 24),
        version: 1,
        updatedAt: times.sort().at(-1) ?? ago(seed.joinedDaysAgo),
      },
      wants: [],
      followsPeople: [...seed.follows],
      followsApps: seed.followsApps.map((slug) => app(slug).id),
      blocked: [],
      muted: [],
      notifications: [],
      invite: { code: code(random, 8), joined: 0 },
      invitedBy: null,
    });
  }

  for (const { handle, apps } of people) {
    const rack = records.get(handle)?.rack;
    for (const [index, item] of rack?.items.entries() ?? []) {
      const written = apps[index];
      if (typeof written !== 'object' || written.on === undefined) continue;
      item.hostId = rack?.hardware[written.on]?.id ?? null;
    }
  }

  // The finishes that need an invitation are explained by one from the moderator.
  if (moderator) {
    for (const seed of people.filter((one) => unlockableFinish(one) && one !== moderator)) {
      const record = records.get(seed.handle);
      const inviter = records.get(moderator.handle);
      if (!record || !inviter) continue;
      record.invitedBy = inviter.handle;
      inviter.invite.joined += 1;
    }
  }

  // Recent history, so that a sample account has something to read.
  for (const person of records.values()) {
    const events: {
      kind: 'copied' | 'followed';
      from: string;
      appId: string | null;
      days: number;
      id: string;
    }[] = [];
    const happened = (kind: 'copied' | 'followed', from: string, appId: string | null, days: number) =>
      events.push({ kind, from, appId, days, id: id('ntf') });
    for (const other of records.values()) {
      if (other === person) continue;
      if (other.followsPeople.includes(person.handle))
        happened('followed', other.handle, null, between(1, 30));
      const copied = other.rack.items.find((item) => item.creditedTo === person.handle);
      if (copied) happened('copied', other.handle, copied.app.id, between(1, 14));
    }
    // Oldest first, grouped as they would have been had they happened live.
    for (const { days, id: eventId, ...event } of events.sort((a, b) => b.days - a.days)) {
      const group = addToNotifications(person.notifications, { ...event, at: now - days * DAY }, eventId);
      group.read = days > 3;
    }
  }

  const reasons = [
    ['private-information', 'The note seems to say more than it should.'],
    ['spam', 'This reads like an advert.'],
    ['abuse', 'The wording is unkind.'],
    ['something-else', 'Please take a look.'],
  ] as const;
  const reportable = [...records.values()].filter(
    (person) => !person.moderator && person.handle !== 'ada' && person.rack.visibility === 'public',
  );
  const reports: ReportRecord[] = reasons.flatMap(([reason, detail], index) => {
    const about = reportable[index];
    if (!about) return [];
    const item = about.rack.items.find((one) => one.note) ?? about.rack.items[0];
    return [
      {
        id: id('rep'),
        aboutHandle: about.handle,
        itemId: item?.id ?? null,
        appName: item?.app.name ?? null,
        reason,
        detail,
        reportedAt: ago(index + 1),
        status: 'open' as const,
      },
    ];
  });

  // One sample account has a list already, taken from the racks of people it follows.
  const saver = records.get('mara');
  for (const [index, handle] of (saver?.followsPeople ?? []).entries()) {
    const known = [...(saver?.rack.items ?? []), ...(saver?.rack.stopped ?? [])].map((one) => one.app.id);
    const wanted = new Set(saver?.wants.map((want) => want.appId));
    const idea = records
      .get(handle)
      ?.rack.items.find((one) => one.note && !known.includes(one.app.id) && !wanted.has(one.app.id));
    if (idea)
      saver?.wants.push({ id: id('wnt'), appId: idea.app.id, from: handle, savedAt: ago(index * 6 + 2) });
  }

  return {
    startedAt: now,
    catalogue: entries,
    apps: new Map(entries.map((entry) => [entry.id, appRef(entry)])),
    appOwners: new Map(),
    people: records,
    retiredHandles: new Set(),
    reports,
    hardwareChanges: new Map(),
    sessions: new Map(),
    emailTokens: new Map(),
    outbox: new Map(),
    challenges: new Map(),
    passkeys: new Map(),
    replies: new Map(),
    attempts: new Map(),
    pushSubscriptions: new Map(),
    delayRandom: createRandom(7),
  };
}
