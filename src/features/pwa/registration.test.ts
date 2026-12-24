import { askToForget } from './registration';

afterEach(() => {
  Reflect.deleteProperty(navigator, 'serviceWorker');
  vi.useRealTimers();
});

const withWorker = (active: unknown) =>
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { getRegistration: () => Promise.resolve(active ? { active } : undefined) },
  });

describe('asking the worker to forget', () => {
  it('is done when there is no worker', async () => {
    await expect(askToForget()).resolves.toBe(true);
    withWorker(null);
    await expect(askToForget()).resolves.toBe(true);
  });

  it('is done when the worker says so', async () => {
    withWorker({
      postMessage: (message: unknown, [port]: MessagePort[]) => {
        expect(message).toEqual({ type: 'forget-account' });
        port?.postMessage(true);
      },
    });
    await expect(askToForget()).resolves.toBe(true);
  });

  it('is not done when no answer comes within two seconds', async () => {
    vi.useFakeTimers();
    withWorker({ postMessage: () => undefined });
    const answer = askToForget();
    await vi.advanceTimersByTimeAsync(2000);
    await expect(answer).resolves.toBe(false);
  });

  it('is done when the browser refuses workers', async () => {
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { getRegistration: () => Promise.reject(new DOMException('No.', 'SecurityError')) },
    });
    await expect(askToForget()).resolves.toBe(true);
  });
});
