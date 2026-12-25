import { isSetApart, listedPeople, visiblePerson } from '../access';
import { sizeOf } from '~/rules/figures';
import { popularity } from '../popularity';
import type { PersonRecord } from '../records';
import { on } from '../router';
import { paginate } from '~/rules/paging';
import { fold } from '~/rules/text';
import { appIds, rackView, summaryView } from '../views';

const visitor = { access: 'visitor' } as const;

function matchesSearch(person: PersonRecord, search: string) {
  return [person.displayName, person.handle, person.bio, ...person.rack.items.map((item) => item.app.name)]
    .map(fold)
    .some((text) => text.includes(search));
}

export const rackRoutes = [
  on('exploreRacks', visitor, ({ me, query }) => {
    const search = fold(query.q?.trim() ?? '');
    const found = listedPeople()
      // A rack with nothing in it has nothing to look at yet.
      .filter((person) => person.rack.items.length > 0 && !isSetApart(me, person))
      .filter(
        (person) =>
          (!search || matchesSearch(person, search)) &&
          (!query.app || person.rack.items.some((item) => item.app.slug === query.app)) &&
          (!query.hardware || person.rack.hardware.some((one) => one.kind === query.hardware)) &&
          (!query.size || sizeOf(person.rack.items.length) === query.size) &&
          (!query.purpose || person.rack.items.some((item) => item.app.category === query.purpose)),
      )
      .sort((a, b) => b.rack.updatedAt.localeCompare(a.rack.updatedAt) || a.handle.localeCompare(b.handle));
    const page = paginate(found, query);
    return { ...page, items: page.items.map((person) => summaryView(person, me)) };
  }),

  on('getRack', visitor, ({ me, params, query }) => {
    const owner = visiblePerson(me, params.handle, query.key);
    return rackView(owner, me);
  }),

  on('compareRacks', visitor, ({ me, params }) => {
    const a = visiblePerson(me, params.handle);
    const b = visiblePerson(me, params.other);
    const inA = appIds(a);
    const inB = appIds(b);
    const onlyA = a.rack.items.filter((item) => !inB.has(item.app.id)).map((item) => item.app);
    const onlyB = b.rack.items.filter((item) => !inA.has(item.app.id)).map((item) => item.app);
    const counts = popularity();
    const suggest = (apps: typeof onlyA) =>
      [...apps].sort((x, y) => (counts.get(y.id) ?? 0) - (counts.get(x.id) ?? 0)).slice(0, 5);
    return {
      a: summaryView(a, me),
      b: summaryView(b, me),
      shared: a.rack.items.filter((item) => inB.has(item.app.id)).map((item) => item.app),
      onlyA,
      onlyB,
      suggestions: { forA: suggest(onlyB), forB: suggest(onlyA) },
    };
  }),
];
