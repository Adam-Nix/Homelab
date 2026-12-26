/**
 * A change of yours makes saved pages out of date, so they are deleted. This fetches the newest of
 * them again once you have stopped changing things, so that they are still there without a connection.
 */
const quietFor = 3000;
/** Enough for your own pages and a few more, without asking for thirty after every change. */
const most = 12;

/** Oldest first, and only ever one person's. */
let lost = { handle: '', paths: new Set<string>() };
let latest = 0;

/** Remembers which pages a change deleted. Anything still being fetched for an earlier one stops. */
export function pagesLost(handle: string, paths: string[]) {
  latest += 1;
  if (lost.handle !== handle) lost = { handle, paths: new Set() };
  for (const path of paths) {
    lost.paths.delete(path);
    lost.paths.add(path);
  }
}

/**
 * One at a time, as nobody is waiting for them, and oldest first, as their order is their age.
 * `fetchPage` says false when a change made its answer out of date. Rejects without a connection.
 */
export async function bringBack(
  fetchPage: (path: string) => Promise<boolean>,
  who: () => Promise<string | null>,
) {
  latest += 1; // Only the last to ask goes on.
  const started = latest;
  await new Promise((resolve) => setTimeout(resolve, quietFor));
  if (started !== latest) return;
  const { handle, paths } = lost;
  for (const path of [...paths].slice(0, -most)) paths.delete(path);
  for (const path of [...paths]) {
    if (started !== latest || (await who()) !== handle) return;
    if (await fetchPage(path)) paths.delete(path);
  }
}
