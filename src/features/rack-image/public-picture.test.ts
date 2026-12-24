// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { loader as badgeRoute } from '~/routes/badge';
import { loader as imageRoute } from '~/routes/rack-image';
import { Busy, renderQueue } from './render-queue';

vi.stubEnv('MOCK_DELAY', '0');

/** The loaders read only the request and the file name, not the rest of what a route gets. */
type Loader = (args: { request: Request; params: { file: string } }) => Promise<Response>;
const image = imageRoute as unknown as Loader;
const badge = badgeRoute as unknown as Loader;
const ask = (loader: Loader, file: string, headers: Record<string, string> = {}) =>
  loader({ request: new Request(`http://rack.test/x/${file}`, { headers }), params: { file } });

describe('pictures of a rack', () => {
  it('draws a PNG and a badge for a public rack, with caching headers', async () => {
    const png = await ask(image, 'ada.png');
    expect(png.status).toBe(200);
    expect(png.headers.get('Content-Type')).toBe('image/png');
    expect(png.headers.get('Cache-Control')).toBe('public, max-age=300');
    const bytes = new Uint8Array(await png.arrayBuffer());
    expect([...bytes.slice(1, 4)]).toEqual([80, 78, 71]);

    const svg = await ask(badge, 'ada.svg');
    expect(await svg.text()).toContain('9 apps');
    const again = await ask(badge, 'ada.svg', { 'If-None-Match': svg.headers.get('ETag') ?? '' });
    expect(again.status).toBe(304);
  });

  it.each(['hugo', 'leila', 'viktor', 'saoirse', 'nobody', '../ada', 'Ada'])(
    'answers a bare 404 for %s',
    async (handle) => {
      for (const [loader, extension] of [
        [image, 'png'],
        [badge, 'svg'],
      ] as const) {
        const reply = await ask(loader, `${handle}.${extension}`);
        expect(reply.status).toBe(404);
        expect(await reply.text()).toBe('');
        expect(reply.headers.get('ETag')).toBeNull();
      }
    },
  );
});

describe('renderQueue', () => {
  it('runs a few at once, draws each picture once and keeps the latest', async () => {
    let running = 0;
    let most = 0;
    const render = vi.fn(async () => {
      most = Math.max(most, (running += 1));
      await new Promise((resolve) => setTimeout(resolve, 5));
      running -= 1;
      return new Uint8Array();
    });
    const draw = renderQueue(render, { atOnce: 2, waiting: 10, keep: 2 });
    await Promise.all(['a', 'a', 'b', 'c', 'd'].map((key) => draw(key, key)));
    expect(render).toHaveBeenCalledTimes(4);
    expect(most).toBe(2);
    await draw('d', 'd');
    expect(render).toHaveBeenCalledTimes(4);
    await draw('a', 'a');
    expect(render).toHaveBeenCalledTimes(5);
  });

  it('refuses when too many are waiting', async () => {
    const draw = renderQueue(() => new Promise<Uint8Array>(() => undefined), {
      atOnce: 1,
      waiting: 0,
      keep: 1,
    });
    void draw('a', 'a');
    await expect(draw('b', 'b')).rejects.toBeInstanceOf(Busy);
  });
});
