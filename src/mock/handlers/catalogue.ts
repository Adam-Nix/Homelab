import { appConfig } from '~/app.config';
import type { AppRef, StopReason } from '~/api/contract/catalogue';
import { isSetApart, listedPeople } from '../access';
import { appRef } from '../build-seed';
import { figure, ranked, reasonBreakdown } from '~/rules/figures';
import { notFound } from '~/rules/problems';
import type { PersonRecord } from '../records';
import { on } from '../router';
import { store, type CatalogueEntry } from '../store';
import { paginate } from '~/rules/paging';
import { fold } from '~/rules/text';

const minimum = appConfig.minimumRacksForFigures;
const visitor = { access: 'visitor' } as const;

const catalogueView = (entry: CatalogueEntry) => ({
  ...appRef(entry),
  slug: entry.slug,
  images: entry.images,
});

export function catalogueApp(slug: string): CatalogueEntry {
  const entry = store().catalogue.find((one) => one.slug === slug);
  if (!entry) throw notFound();
  return entry;
}

function related(groups: string[][]) {
  const list = ranked(groups, groups.length, minimum);
  if (list.status !== 'ok') return list;
  const items = list.items.flatMap(({ key, count }) => {
    const app = store().apps.get(key);
    return app ? [{ app, racks: count }] : [];
  });
  return { status: 'ok' as const, basis: list.basis, items };
}

/** One group per person, of the catalogue apps on the other end of their moves. */
function moves(
  people: PersonRecord[],
  from: (id: string) => boolean,
  to: (id: string) => boolean,
  pick: 'from' | 'to',
) {
  return people.flatMap((person) => {
    const matching = person.rack.stopped.filter(
      (stopped) => stopped.movedToAppId !== null && from(stopped.app.id) && to(stopped.movedToAppId),
    );
    const ids = matching
      .map((stopped) => (pick === 'from' ? stopped.app.id : (stopped.movedToAppId ?? '')))
      .filter((id) => store().catalogue.some((entry) => entry.id === id));
    return ids.length > 0 ? [ids] : [];
  });
}

function appPage(entry: CatalogueEntry, me: PersonRecord | null) {
  const listed = listedPeople();
  const running = listed.filter((person) => person.rack.items.some((item) => item.app.id === entry.id));
  const stoppedBy = listed.flatMap((person) => {
    const stopped = person.rack.stopped.find((one) => one.app.id === entry.id);
    return stopped ? [{ person, stopped }] : [];
  });
  const any = () => true;
  const isThis = (id: string) => id === entry.id;
  const reasons = reasonBreakdown(
    stoppedBy.map(({ stopped }) => stopped.reason),
    minimum,
  );
  const speaking = (person: PersonRecord) => !isSetApart(me, person);
  const who = ({ handle, displayName }: PersonRecord) => ({ handle, displayName });

  return {
    app: catalogueView(entry),
    description: entry.description,
    officialUrl: entry.officialUrl,
    racks: figure(running.length, running.length, minimum),
    oftenWith: related(
      running.map((person) =>
        person.rack.items
          .map((item) => item.app.id)
          .filter((id) => id !== entry.id && store().catalogue.some((one) => one.id === id)),
      ),
    ),
    movedFrom: related(moves(listed, any, isThis, 'from')),
    movedTo: related(moves(listed, isThis, any, 'to')),
    stopReasons:
      reasons.status === 'ok'
        ? {
            status: 'ok' as const,
            basis: reasons.basis,
            items: reasons.items.map(({ key, count }: { key: StopReason; count: number }) => ({
              reason: key,
              people: count,
            })),
          }
        : reasons,
    keepNotes: running
      .filter(speaking)
      .flatMap((person) =>
        person.rack.items
          .filter((item) => item.app.id === entry.id && item.note)
          .map((item) => ({ ...who(person), note: item.note, at: item.addedAt })),
      )
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 6),
    stopNotes: stoppedBy
      .filter(({ person, stopped }) => speaking(person) && stopped.note)
      .sort((a, b) => b.stopped.stoppedAt.localeCompare(a.stopped.stoppedAt))
      .slice(0, 6)
      .map(({ person, stopped }) => ({ ...who(person), note: stopped.note, reason: stopped.reason })),
    similar: entry.similar.flatMap((slug): AppRef[] => {
      const other = store().catalogue.find((one) => one.slug === slug);
      return other ? [appRef(other)] : [];
    }),
    viewer: {
      isFollowing: me?.followsApps.includes(entry.id) ?? false,
      isWanted: me?.wants.some((want) => want.appId === entry.id) ?? false,
      isInRack: me?.rack.items.some((item) => item.app.id === entry.id) ?? false,
    },
  };
}

export const catalogueRoutes = [
  on('listApps', visitor, ({ me, query, header }) => {
    const search = fold(query.q?.trim() ?? '');
    const found = store()
      .catalogue.filter(
        (entry) =>
          (!query.category || entry.category === query.category) &&
          (!search || fold(`${entry.name} ${entry.summary}`).includes(search)),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
    // The one reply that is the same for every visitor.
    if (!me) header('Cache-Control', 'public, max-age=300');
    const page = paginate(found, query);
    return { ...page, items: page.items.map(catalogueView) };
  }),

  on('getApp', visitor, ({ me, params }) => appPage(catalogueApp(params.slug), me)),
];
