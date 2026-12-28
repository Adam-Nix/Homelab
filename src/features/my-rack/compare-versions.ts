import type { AppRef } from '~/api/contract/catalogue';
import type { Hardware, MyRack } from '~/api/contract/racks';
import { appKey } from '~/offline/identity';
import { describeHardware, machineOf } from '~/rules/machines';

export type Compared = Pick<MyRack, 'items' | 'stopped' | 'visibility' | 'finish' | 'hardware'>;

/** Entries for the same app on both sides, and the names that only one side has. */
function match<T extends { app: AppRef }>(mine: T[], theirs: T[]) {
  const unmatched = new Map(theirs.map((entry) => [appKey(entry.app), entry]));
  const both: [T, T][] = [];
  const onlyMine: string[] = [];
  for (const entry of mine) {
    const other = unmatched.get(appKey(entry.app));
    if (other) both.push([entry, other]);
    else onlyMine.push(entry.app.name);
    unmatched.delete(appKey(entry.app));
  }
  return { both, onlyMine, onlyTheirs: [...unmatched.values()].map((entry) => entry.app.name) };
}

const names = <T extends { app: AppRef }>(pairs: [T, T][], differ: (mine: T, theirs: T) => boolean) =>
  pairs.filter(([mine, theirs]) => differ(mine, theirs)).map(([mine]) => mine.app.name);

/**
 * The longest set of places that is already in rising order, side by side or not.
 * Everything outside it is the fewest entries that have to move.
 */
function inOrder(places: number[]) {
  let longest: number[] = [];
  const runs: number[][] = [];
  for (const place of places) {
    let before: number[] = [];
    for (const run of runs) {
      if (run.length > before.length && (run.at(-1) ?? place) < place) before = run;
    }
    const run = [...before, place];
    runs.push(run);
    if (run.length > longest.length) longest = run;
  }
  return new Set(longest);
}

/** Someone's own app is only what they said about it. */
const said = ({ name, category, summary }: AppRef) => JSON.stringify([name, category, summary]);

const specs = (machine: Hardware) => describeHardware([machine]);

/** The machines in `list` that `other` has no equal for, counting each one once. */
function unequalled(list: Hardware[], other: Hardware[]) {
  const left = other.map(specs);
  return list.filter((machine) => {
    const at = left.indexOf(specs(machine));
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
}

/** What sets two versions of a rack apart. Apps are matched by app, never by position. */
export function compare(mine: Compared, theirs: Compared) {
  const apps = match(mine.items, theirs.items);
  const stopped = match(mine.stopped, theirs.stopped);
  const places = apps.both.map(([, other]) => theirs.items.indexOf(other));
  const stay = inOrder(places);
  const target = (app: AppRef | null) => app && appKey(app);
  return {
    onlyMine: apps.onlyMine,
    onlyTheirs: apps.onlyTheirs,
    notes: names(apps.both, (a, b) => a.note !== b.note),
    machines: names(apps.both, (a, b) => machineOf(mine.hardware, a) !== machineOf(theirs.hardware, b)),
    descriptions: names(apps.both, (a, b) => a.app.slug === null && said(a.app) !== said(b.app)),
    moved: apps.both.filter((_, index) => !stay.has(places[index] ?? -1)).map(([entry]) => entry.app.name),
    stoppedOnlyMine: stopped.onlyMine,
    stoppedOnlyTheirs: stopped.onlyTheirs,
    stoppedReasons: names(stopped.both, (a, b) => a.reason !== b.reason),
    stoppedNotes: names(stopped.both, (a, b) => a.note !== b.note),
    stoppedMovedTo: names(stopped.both, (a, b) => target(a.movedTo) !== target(b.movedTo)),
    visibility: mine.visibility !== theirs.visibility,
    finish: mine.finish !== theirs.finish,
    hardwareOnlyMine: unequalled(mine.hardware, theirs.hardware),
    hardwareOnlyTheirs: unequalled(theirs.hardware, mine.hardware),
  };
}
