import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Notification } from '~/api/contract/account';
import { keys } from '~/api/queries';
import { answer, appRef, renderScreen, someone } from '../../../tests/support/signed-in-screen';
import { NotificationsPage } from './NotificationsPage';

const api = vi.hoisted(() => ({
  listNotifications: vi.fn(),
  markNotificationsRead: vi.fn(),
  getSession: vi.fn(),
}));
vi.mock('~/api/browser-client', () => ({ browserApi: () => Promise.resolve(api) }));

const session = { person: someone('Ada'), role: 'member', csrfToken: 't', unreadNotifications: 1 };

const entry = (id: string, names: string[], othersCount = 0, read = true): Notification => ({
  id,
  kind: 'copied',
  people: names.map(someone),
  othersCount,
  app: appRef('Immich'),
  at: `2026-12-2${id}T10:00:00.000Z`,
  read,
});

beforeEach(() => {
  vi.resetAllMocks();
  api.getSession.mockResolvedValue(answer(session));
  api.markNotificationsRead.mockResolvedValue(answer(null));
});

const open = (items: Notification[], nextCursor: string | null = null) => {
  api.listNotifications.mockResolvedValueOnce(answer({ items, nextCursor }));
  const client = new QueryClient();
  client.setQueryData(keys.session, answer(session));
  return renderScreen(<NotificationsPage />, client);
};

const sentences = () => screen.getAllByRole('listitem').map((item) => item.querySelector('p')?.textContent);

describe('notifications', () => {
  it('accounts for the people it does not name', async () => {
    open([entry('2', ['Nadia', 'Freya', 'Priya'], 2), entry('1', ['Tomek', 'Mara', 'Ada'])]);
    await screen.findByRole('list', { name: 'Notifications, newest first' });
    const lines = screen.getAllByRole('listitem').map((one) => one.querySelectorAll('p')[1]?.textContent);
    expect(lines).toEqual(['With Freya, Priya and 2 more', 'With Mara, Ada']);
  });

  it('words one, two, three and many people', async () => {
    open([
      entry('4', ['Tomek']),
      entry('3', ['Tomek', 'Mara']),
      entry('2', ['Tomek', 'Mara', 'Ada']),
      entry('1', ['Tomek', 'Mara', 'Ada'], 4),
    ]);
    await screen.findByRole('list', { name: 'Notifications, newest first' });
    expect(sentences().map((line) => line?.trim())).toEqual([
      'Tomek copied Immich from your homelab',
      'Tomek and Mara copied Immich from your homelab',
      'Tomek and 2 others copied Immich from your homelab',
      'Tomek and 6 others copied Immich from your homelab',
    ]);
    expect(screen.getAllByRole('link', { name: 'Ada' })).toHaveLength(2);
  });

  it('marks unread ones in words, then tells the service and clears the count', async () => {
    const client = open([entry('2', ['Mara'], 0, false), entry('1', ['Tomek'])]);
    expect(await screen.findByText('New')).toBeVisible();
    await waitFor(() =>
      expect(api.markNotificationsRead).toHaveBeenCalledWith({ body: { upTo: '2026-12-22T10:00:00.000Z' } }),
    );
    await waitFor(() =>
      expect(client.getQueryData(keys.session)).toMatchObject({ data: { unreadNotifications: 0 } }),
    );
    // Still marked while it is being read.
    expect(screen.getByText('New')).toBeVisible();
  });

  it('shows older ones on request', async () => {
    open([entry('2', ['Mara'])], 'next');
    api.listNotifications.mockResolvedValueOnce(answer({ items: [entry('1', ['Tomek'])], nextCursor: null }));
    await userEvent.click(await screen.findByRole('button', { name: 'Show more' }));
    expect(await screen.findByRole('link', { name: 'Tomek' })).toHaveAttribute('href', '/@tomek');
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('explains an empty list', async () => {
    open([]);
    expect(await screen.findByRole('heading', { name: 'Nothing about you yet' })).toBeVisible();
  });
});
