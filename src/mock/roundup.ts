import type { Roundup } from '~/api/contract/account';
import { appConfig } from '~/app.config';
import { isListed, isSetApart, listedPeople } from './access';
import { DAY } from './build-seed';
import { figure, isSimilar, ranked } from '~/rules/figures';
import type { PersonRecord } from './records';
import { store } from './store';
import { appById, appIds, changesOf, personRef } from './views';

const minimum = appConfig.minimumRacksForFigures;

export function roundupFor(me: PersonRecord): Roundup {
  // The last seven whole days before the day the service started.
  const end = new Date(store().startedAt);
  end.setUTCHours(0, 0, 0, 0);
  const weekEnd = end.toISOString();
  const weekStart = new Date(end.getTime() - 7 * DAY).toISOString();
  const inWeek = (at: string) => at >= weekStart && at < weekEnd;

  const listed = listedPeople().filter((person) => person.handle !== me.handle);
  const mine = appIds(me);
  const similar = listed.filter((person) => isSimilar(mine, appIds(person)));

  const trend = (groups: string[][]) => {
    const list = ranked(groups, similar.length, minimum);
    if (list.status !== 'ok') return list;
    return {
      status: 'ok' as const,
      basis: list.basis,
      items: list.items.map(({ key, count }) => ({ app: appById(key), racks: count })),
    };
  };
  const addedBy = (person: PersonRecord) =>
    person.rack.items.filter((item) => inWeek(item.addedAt)).map((item) => item.app.id);

  return {
    weekStart,
    weekEnd,
    similarSetups: figure(similar.length, similar.length, minimum),
    added: trend(similar.map(addedBy)),
    leaving: trend(
      similar.map((person) =>
        person.rack.stopped.filter((one) => inWeek(one.stoppedAt)).map((one) => one.app.id),
      ),
    ),
    followedApps: me.followsApps.map((id) => {
      const running = listed.filter((person) => appIds(person).has(id));
      const joined = running.filter((person) => addedBy(person).includes(id));
      return { app: appById(id), addedBy: figure(joined.length, running.length, minimum) };
    }),
    people: me.followsPeople.flatMap((handle) => {
      const person = store().people.get(handle);
      // Someone who has since hidden their rack drops out.
      if (!person || !isListed(person) || isSetApart(me, person)) return [];
      const changes = changesOf(person).filter((change) => inWeek(change.at));
      return changes.length > 0 ? [{ person: personRef(person), changes }] : [];
    }),
  };
}
