import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRoutesStub } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '~/app/query-client';
import { ToastProvider } from '~/components/Toasts';
import { readDraft } from '~/features/draft/draft-rack';
import { browser } from '~/mock/test-browser';
import { HomePage } from './HomePage';

const service = vi.hoisted((): { api: unknown } => ({ api: null }));
vi.mock('~/api/browser-client', () => ({ browserApi: () => Promise.resolve(service.api) }));

function open() {
  const Stub = createRoutesStub([{ path: '/', Component: HomePage }]);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ToastProvider>
        <Stub />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const rack = () => screen.getByRole('list', { name: /practice rack/ });
const unit = (name: string) => within(rack()).getByRole('button', { name: new RegExp(`^${name}`) });
const names = () => (readDraft()?.items ?? []).map((item) => item.app.name);

describe('home page', () => {
  beforeEach(() => {
    vi.stubEnv('MOCK_DELAY', '0');
    localStorage.clear();
    service.api = browser().api;
  });

  it('starts with a small rack and adds an app at the top, with undo', async () => {
    const user = open();
    await waitFor(() => expect(within(rack()).getAllByRole('listitem')).toHaveLength(3));
    expect(readDraft()).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Immich' }));
    expect(names()[0]).toBe('Immich');
    expect(screen.getByRole('button', { name: /Immich, already in the rack/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(names()).not.toContain('Immich');
  });

  it('moves an app, says where it went, and takes it out with undo', async () => {
    const user = open();
    await waitFor(() => unit('Pi-hole'));
    await user.click(unit('Pi-hole'));
    await user.click(await screen.findByRole('button', { name: 'Move to top' }, { timeout: 5000 }));
    expect(screen.getByText('Pi-hole is now 1 of 3')).toBeInTheDocument();
    expect(names()[0]).toBe('Pi-hole');

    await user.click(screen.getByRole('button', { name: 'Take out of rack' }));
    expect(names()).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(names()[0]).toBe('Pi-hole');
  });

  it('warns about an address in a note and refuses a password', async () => {
    const user = open();
    await waitFor(() => unit('Jellyfin'));
    await user.click(unit('Jellyfin'));
    const note = await screen.findByRole('textbox', { name: /Why it’s here/ });

    await user.type(note, 'password=hunter22');
    await user.click(screen.getByRole('button', { name: 'Save note' }));
    expect(note).toHaveAccessibleDescription(/key or a password/);
    expect(readDraft()).toBeNull();

    await user.clear(note);
    await user.type(note, 'on 192.168.1.4');
    await user.click(screen.getByRole('button', { name: 'Save note' }));
    await user.click(screen.getByRole('button', { name: 'Save anyway' }));
    expect(readDraft()?.items[0]?.note).toBe('on 192.168.1.4');
  });

  it('shows a saved draft, and keeps the starter when asked to', async () => {
    const user = open();
    await user.click(await screen.findByRole('link', { name: 'Keep this rack' }));
    expect(names()).toEqual(['Jellyfin', 'Home Assistant', 'Pi-hole']);
  });

  it('says what one person said when there are too few for a figure', async () => {
    open();
    expect(await screen.findByText(/a figure needs 20 people/i)).toBeInTheDocument();
  });
});
