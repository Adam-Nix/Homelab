import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { type AccountRecord, type EditQueue, emptyRecord } from './queue';

/** One shared record, as every tab of a browser has. jsdom has no Web Locks, like a plain http page. */
function sharedQueue(lease: AccountRecord['lease'] = null) {
  let record: AccountRecord = { ...emptyRecord('jo'), lease };
  const update: EditQueue['update'] = (_, change) => {
    record = change(record);
    return Promise.resolve(record);
  };
  return { queue: { update } as EditQueue, lease: () => record.lease };
}

/** A page of its own: the module names the page when it loads. */
async function newPage() {
  vi.resetModules();
  return (await import('./lock')).onlyOneTab;
}

const work = () => Promise.resolve('sent');

beforeEach(() => {
  sessionStorage.clear();
  expect('locks' in navigator).toBe(false);
});
afterEach(() => vi.useRealTimers());

it('takes over at once from the page this tab has just left', async () => {
  const { queue, lease } = sharedQueue();
  const first = await newPage();
  void first(queue, 'jo', () => new Promise(() => undefined));
  await vi.waitFor(() => expect(lease()).not.toBeNull());
  window.dispatchEvent(new Event('pagehide'));
  const second = await newPage();
  expect(await second(queue, 'jo', work)).toBe('sent');
});

it('stays out while another open tab is sending, a copied one included', async () => {
  const { queue, lease } = sharedQueue();
  const first = await newPage();
  void first(queue, 'jo', () => new Promise(() => undefined));
  await vi.waitFor(() => expect(lease()).not.toBeNull());
  const second = await newPage();
  expect(await second(queue, 'jo', work)).toBeNull();
});

it('takes over from a tab that was closed once its time is up', async () => {
  const { queue } = sharedQueue({ by: 'gone', until: Date.now() - 1 });
  expect(await (await newPage())(queue, 'jo', work)).toBe('sent');
});
