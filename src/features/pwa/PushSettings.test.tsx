import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PushSettings } from './PushSettings';

const api = {
  getPushKey: vi.fn(() => Promise.resolve({ data: { publicKey: 'BAEC' } })),
  subscribePush: vi.fn(() => Promise.resolve({ data: { id: 'push_1' } })),
  unsubscribePush: vi.fn(() => Promise.resolve({ data: null })),
  editSettings: vi.fn(() => Promise.resolve({ data: {} })),
};
vi.mock('~/api/browser-client', () => ({ browserApi: () => Promise.resolve(api) }));
vi.mock('~/app/site', () => ({ useSite: () => ({ mock: true }) }));

const subscription = {
  toJSON: () => ({ endpoint: 'https://push.example/1', keys: { p256dh: 'p', auth: 'a' } }),
  unsubscribe: vi.fn(() => Promise.resolve(true)),
};

function browser(permission: NotificationPermission, answer: NotificationPermission = permission) {
  let current: typeof subscription | null = null;
  const pushManager = {
    getSubscription: vi.fn(() => Promise.resolve(current)),
    subscribe: () => Promise.resolve((current = subscription)),
  };
  const requestPermission = vi.fn(() => Promise.resolve(answer));
  vi.stubGlobal('PushManager', vi.fn());
  vi.stubGlobal('Notification', { permission, requestPermission });
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { getRegistration: () => Promise.resolve({ pushManager }) },
  });
  return { requestPermission, pushManager };
}

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
  localStorage.clear();
  vi.clearAllMocks();
});

describe('push settings', () => {
  it('asks only after a tap, then subscribes, and can be turned off', async () => {
    const { requestPermission } = browser('default', 'granted');
    render(<PushSettings />);
    const on = await screen.findByRole('button', { name: 'Turn on notifications' });
    expect(requestPermission).not.toHaveBeenCalled();
    expect(screen.getByText(/no real message will arrive/)).toBeInTheDocument();

    await userEvent.click(on);
    await userEvent.click(await screen.findByRole('button', { name: 'Turn off notifications' }));
    expect(api.subscribePush).toHaveBeenCalledOnce();
    expect(api.unsubscribePush).toHaveBeenCalledWith({ params: { id: 'push_1' } });
    expect(await screen.findByRole('button', { name: 'Turn on notifications' })).toBeInTheDocument();
  });

  it('keeps focus on the one button, and says what happened in one region', async () => {
    browser('default', 'granted');
    render(<PushSettings />);
    const button = await screen.findByRole('button', { name: 'Turn on notifications' });
    const region = screen.getByRole('status');
    await userEvent.click(button);
    expect(await screen.findByRole('button', { name: 'Turn off notifications' })).toBe(button);
    expect(region).toHaveTextContent('Notifications are on for this device.');
    await userEvent.click(button);
    expect(await screen.findByRole('button', { name: 'Turn on notifications' })).toHaveFocus();
    expect(region).toHaveTextContent('Notifications are off for this device.');
  });

  it('does not ask for a subscription before there is permission', async () => {
    const { pushManager } = browser('default');
    render(<PushSettings />);
    await screen.findByRole('button', { name: 'Turn on notifications' });
    expect(pushManager.getSubscription).not.toHaveBeenCalled();
  });

  it('explains a block instead of offering a button', async () => {
    browser('denied');
    render(<PushSettings />);
    expect(await screen.findByText(/blocked for this site/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('explains when the browser cannot do it', async () => {
    render(<PushSettings />);
    expect(await screen.findByText(/can’t receive notifications/)).toBeInTheDocument();
  });

  it('leaves nothing switched on when the service cannot be told', async () => {
    browser('default', 'granted');
    api.subscribePush.mockRejectedValueOnce(new Error('no'));
    render(<PushSettings />);
    await userEvent.click(await screen.findByRole('button', { name: 'Turn on notifications' }));
    expect(await screen.findByText(/weren’t turned on/)).toBeInTheDocument();
    expect(subscription.unsubscribe).toHaveBeenCalled();
  });
});
