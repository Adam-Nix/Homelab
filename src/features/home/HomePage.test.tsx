import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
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

const rack = () => screen.getByRole('list', { name: /practice homelab/ });
const unit = (name: string) => within(rack()).getByRole('button', { name: new RegExp(`^${name}`) });
const names = () => (readDraft()?.items ?? []).map((item) => item.app.name);

describe('home page', () => {
  beforeEach(() => {
    vi.stubEnv('MOCK_DELAY', '0');
    localStorage.clear();
    service.api = browser().api;
    // jsdom has no layout, so it leaves this out.
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('starts with a small rack and adds an app at the top, with undo', async () => {
    const user = open();
    await waitFor(() => expect(within(rack()).getAllByRole('listitem')).toHaveLength(3));
    expect(readDraft()).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Immich' }));
    expect(names()[0]).toBe('Immich');
    expect(screen.getByRole('button', { name: /Immich, already in the homelab/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(names()).not.toContain('Immich');
    expect(await screen.findByText('Immich taken out')).toBeInTheDocument();
  });

  it('moves an app, says where it went, and takes it out with undo', async () => {
    const user = open();
    await waitFor(() => unit('Pi-hole'));
    await user.click(unit('Pi-hole'));
    await user.click(await screen.findByRole('button', { name: 'Move to top' }, { timeout: 5000 }));
    expect(screen.getByText('Pi-hole is now 1 of 3')).toBeInTheDocument();
    expect(names()[0]).toBe('Pi-hole');

    await user.click(screen.getByRole('button', { name: 'Take out of homelab' }));
    expect(names()).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(names()[0]).toBe('Pi-hole');
    expect(await screen.findByText('Pi-hole is back in your homelab.')).toBeInTheDocument();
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
    await user.click(await screen.findByRole('link', { name: 'Keep this homelab' }));
    expect(names()).toEqual(['Jellyfin', 'Home Assistant', 'Pi-hole']);
  });

  it('offers all eight common apps', async () => {
    open();
    for (const name of ['Immich', 'Vaultwarden', 'Nextcloud', 'AdGuard Home', 'Uptime Kuma']) {
      expect(await screen.findByRole('button', { name })).toBeInTheDocument();
    }
    for (const name of ['Paperless-ngx', 'Plex', 'Syncthing']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('gives focus back to the app that was opened, after it has moved', async () => {
    const user = open();
    await waitFor(() => unit('Pi-hole'));
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    await user.click(unit('Pi-hole'));
    await user.click(await screen.findByRole('button', { name: 'Move to top' }, { timeout: 5000 }));
    // The drawer's heading took focus without moving the page.
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    focus.mockRestore();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(unit('Pi-hole')).toHaveFocus();
  });

  it('gives focus to the app in its place after one is taken out', async () => {
    const user = open();
    await waitFor(() => unit('Jellyfin'));
    await user.click(unit('Jellyfin'));
    await user.click(await screen.findByRole('button', { name: 'Take out of homelab' }, { timeout: 5000 }));
    expect(unit('Home Assistant')).toHaveFocus();
  });

  it('has Undo one Tab away after an app is taken out', async () => {
    const user = open();
    await waitFor(() => unit('Jellyfin'));
    await user.click(unit('Jellyfin'));
    await user.click(await screen.findByRole('button', { name: 'Take out of homelab' }, { timeout: 5000 }));
    expect(unit('Home Assistant')).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveFocus();
  });

  it('tells a signed-in person above the rack that this one is for trying things', async () => {
    const signedIn = browser();
    await signedIn.seeded('ada');
    service.api = signedIn.api;
    open();
    const line = await screen.findByText(/This one is for trying things out/);
    await waitFor(() => rack());
    expect(line.compareDocumentPosition(rack()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('does not store an empty rack over the starter when the apps did not load', async () => {
    const working = browser().api;
    service.api = { ...working, listApps: () => Promise.reject(new Error('down')) };
    const user = open();
    await user.click(await screen.findByRole('radio', { name: 'Office beige' }));
    expect(screen.getByRole('radio', { name: 'Office beige' })).toBeChecked();
    await user.click(screen.getByRole('link', { name: 'Keep this homelab' }));
    expect(readDraft()).toBeNull();
  });

  it('never shows half a starter when one app did not load', async () => {
    const { api } = browser();
    service.api = {
      ...api,
      listApps: (input: { query?: { q?: string } }) =>
        /jellyfin/i.test(input.query?.q ?? '') ? Promise.reject(new Error('No.')) : api.listApps(input),
    };
    const user = open();
    await screen.findByRole('button', { name: 'Immich' }, { timeout: 8000 });
    await user.click(screen.getByRole('radio', { name: 'Office beige' }));
    expect(readDraft()).toBeNull();
  }, 15_000);

  it('shows every app in the example rack and fills out the row with blank ports', async () => {
    open();
    const example = await screen.findByRole('region', { name: 'What Ada runs' });
    await waitFor(() => expect(within(example).getAllByRole('listitem')).toHaveLength(9));
    expect(example.querySelectorAll('li[aria-hidden]')).toHaveLength(7);
  });

  it('shows nobody’s own rack as the example, whoever took the handle', async () => {
    const { api } = browser();
    const getRack = vi.fn(async (input: Parameters<typeof api.getRack>[0]) => {
      const found = await api.getRack(input);
      return { ...found, data: { ...found.data, owner: { ...found.data.owner, sample: false } } };
    });
    service.api = { ...api, getRack };
    open();
    await waitFor(() => expect(getRack).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole('region', { name: /What Ada runs/ })).toBeNull());
  });

  it('offers no instructions that need JavaScript without it', () => {
    const Stub = createRoutesStub([{ path: '/', Component: HomePage }]);
    const html = renderToString(
      <QueryClientProvider client={createQueryClient()}>
        <Stub />
      </QueryClientProvider>,
    );
    const page = new DOMParser().parseFromString(html, 'text/html');
    for (const words of [/yours to change/, /homelab is empty|Open an app/]) {
      const found = [...page.querySelectorAll('p')].find((one) => words.test(one.textContent));
      // Parsed in another document, which the DOM matchers do not accept.
      expect(found?.hasAttribute('data-needs-script')).toBe(true);
    }
    expect(page.querySelector('noscript')?.textContent).toContain('needs JavaScript');
  });
});
