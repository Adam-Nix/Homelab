import { afterEach, describe, expect, it, vi } from 'vitest';
import { readImages } from './read-images';

function fakeWorker() {
  const worker = {
    onmessage: null as ((event: MessageEvent) => void) | null,
    onerror: null,
    postMessage: vi.fn(),
    terminate: vi.fn(),
  };
  // Only the four members above are used.
  return { worker, create: () => worker as unknown as Worker };
}

afterEach(() => vi.useRealTimers());

describe('readImages', () => {
  it('ends the worker once it has answered', async () => {
    const { worker, create } = fakeWorker();
    const reading = readImages('services: {}', 1000, create);
    worker.onmessage?.({ data: { ok: true, images: [] } } as MessageEvent);
    await expect(reading).resolves.toEqual({ ok: true, images: [] });
    expect(worker.terminate).toHaveBeenCalled();
  });

  it('ends a worker that takes too long', async () => {
    vi.useFakeTimers();
    const { worker, create } = fakeWorker();
    const reading = readImages('services: {}', 1000, create);
    await vi.advanceTimersByTimeAsync(1001);
    await expect(reading).resolves.toEqual({ ok: false, error: 'timeout' });
    expect(worker.terminate).toHaveBeenCalled();
  });

  it('blames a worker that cannot load on itself, not on the file', async () => {
    const { worker, create } = fakeWorker();
    const reading = readImages('services: {}', 1000, create);
    const failed = worker.onerror as unknown as (event: Event) => void;
    failed(new Event('error'));
    await expect(reading).resolves.toEqual({ ok: false, error: 'no-reader' });
  });

  it('does not start a worker for an oversized file', async () => {
    const { worker, create } = fakeWorker();
    await expect(readImages('x'.repeat(300_000), 1000, create)).resolves.toMatchObject({ ok: false });
    expect(worker.postMessage).not.toHaveBeenCalled();
  });
});
