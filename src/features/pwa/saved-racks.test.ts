import { fakeCaches } from '~/sw/fake-caches';
import { readSaved } from './saved-racks';

afterEach(() => vi.unstubAllGlobals());

const rack = (handle: string, isOwner = false) =>
  Response.json({
    owner: { handle, displayName: handle.toUpperCase() },
    items: [{}, {}],
    viewer: { isOwner },
  });

it('lists the racks looked at, newest first, without your own or anything damaged', async () => {
  vi.stubGlobal('caches', fakeCaches());
  await (await caches.open('private-account')).put('/__account', Response.json({ handle: 'me' }));
  const racks = await caches.open('private-racks');
  await racks.put('/v1/racks/mara', rack('mara'));
  await racks.put('/v1/racks/me', rack('me', true));
  await racks.put('/v1/racks/broken', new Response('not json'));
  await racks.put('/v1/racks/rowan', rack('rowan'));

  const saved = await readSaved();
  expect(saved.own).toBe('me');
  expect(saved.racks.map(({ handle, apps }) => [handle, apps])).toEqual([
    ['rowan', 2],
    ['mara', 2],
  ]);
});
