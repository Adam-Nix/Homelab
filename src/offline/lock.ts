import type { EditQueue } from './queue';

const tab = Math.random().toString(36).slice(2);
const leftBy = 'homelab-left-by';

/**
 * The page this tab showed before, whose lease nobody is using any more. It is written only on the
 * way out, so that a copy made of an open tab does not take that tab for one that has gone.
 */
function pageBefore(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const before = sessionStorage.getItem(leftBy);
    sessionStorage.removeItem(leftBy);
    window.addEventListener('pagehide', () => {
      try {
        sessionStorage.setItem(leftBy, tab);
      } catch {
        // The lease then runs out by itself.
      }
    });
    return before;
  } catch {
    return null;
  }
}
const before = pageBefore();
/** Long enough for one slow request; renewed while the work goes on. */
const lease = 30_000;

/** Without the Web Locks API, a lease in the shared record keeps other tabs out. */
async function withLease<T>(queue: EditQueue, handle: string, work: () => Promise<T>): Promise<T | null> {
  const claim = () =>
    queue.update(handle, (record) => {
      const { lease: held } = record;
      const free = !held || held.by === tab || held.by === before || held.until < Date.now();
      return free ? { ...record, lease: { by: tab, until: Date.now() + lease } } : record;
    });
  if ((await claim()).lease?.by !== tab) return null;
  const renew = setInterval(() => void claim().catch(() => undefined), lease / 3);
  try {
    return await work();
  } finally {
    clearInterval(renew);
    // The database may have been deleted meanwhile; a lease left behind runs out by itself.
    await queue.update(handle, (record) => ({ ...record, lease: null })).catch(() => undefined);
  }
}

/** Runs `work` in one tab at a time. `null` means another tab is already doing it. */
export async function onlyOneTab<T>(
  queue: EditQueue,
  handle: string,
  work: () => Promise<T>,
): Promise<T | null> {
  // Older browsers lack it, whatever the type says.
  const locks = (navigator as { locks?: LockManager }).locks;
  if (!locks) return withLease(queue, handle, work);
  return locks.request(`homelab-sync:${handle}`, work);
}
