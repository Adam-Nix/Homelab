import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ComposeImport from './ComposeImport';
import { parseImages } from './parse-images';

const listApps = vi.fn();
vi.mock('~/api/browser-client', () => ({ browserApi: () => Promise.resolve({ listApps }) }));

/** jsdom has no workers, so this one runs the same parser in place. */
class InlineWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  terminate = vi.fn();
  postMessage(text: string) {
    queueMicrotask(() => this.onmessage?.({ data: parseImages(text) }));
  }
}

const app = (slug: string, name: string) => ({
  id: slug,
  slug,
  name,
  images: [`${slug}/${slug}`],
  summary: '',
  category: 'media',
  cable: 'blue',
  caution: null,
});

beforeEach(() => {
  vi.stubGlobal('Worker', InlineWorker);
  listApps.mockResolvedValue({
    data: { items: [app('jellyfin', 'Jellyfin'), app('kavita', 'Kavita')], nextCursor: null },
  });
});
afterEach(() => vi.unstubAllGlobals());

async function paste(text: string, ownAppIds: string[] = []) {
  const user = userEvent.setup();
  const onConfirm = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ComposeImport
        ownAppIds={ownAppIds}
        onConfirm={onConfirm}
        visibility="public"
        onLinkOnly={() => undefined}
      />
    </QueryClientProvider>,
  );
  const field = screen.getByRole('textbox', { name: 'Your Compose file' });
  await user.click(field);
  await user.paste(text);
  await user.click(screen.getByRole('button', { name: 'Find my apps' }));
  return { user, onConfirm, field };
}

const file = 'services:\n  a: {image: jellyfin/jellyfin}\n  b: {image: kavita/kavita}\n  c: {image: redis}';

describe('ComposeImport', () => {
  it('adds only what is ticked, and empties the field', async () => {
    const { user, onConfirm, field } = await paste(file);
    const jellyfin = await screen.findByRole('checkbox', { name: /Jellyfin/ });
    expect(field).toHaveValue('');
    expect(jellyfin).not.toBeChecked();
    expect(screen.getByText('redis')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add ticked apps' }));
    expect(onConfirm).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Tick all' }));
    await user.click(screen.getByRole('button', { name: 'Add 2 apps' }));
    expect(onConfirm.mock.calls[0]?.[0]).toMatchObject([{ id: 'jellyfin' }, { id: 'kavita' }]);
  });

  it('does not ask for ticks when everything found is already in the rack', async () => {
    await paste(file, ['jellyfin', 'kavita']);
    expect(await screen.findByRole('heading', { name: 'Nothing new to add' })).toHaveFocus();
    expect(screen.queryByText(/Tick the ones to add/)).not.toBeInTheDocument();
  });

  it('says which apps are already in the rack', async () => {
    await paste(file, ['jellyfin']);
    expect(await screen.findByText(/1 app is already there/)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /Jellyfin/ })).not.toBeInTheDocument();
  });

  it('empties the field when the file cannot be read, and says so', async () => {
    const { field } = await paste('services: [');
    expect(await screen.findByText(/couldn’t be read as YAML/)).toBeInTheDocument();
    expect(field).toHaveValue('');
  });

  it('keeps the text, and says why, when the reader cannot be loaded', async () => {
    class Broken extends InlineWorker {
      onerror: ((event: Event) => void) | null = null;
      override postMessage() {
        queueMicrotask(() => this.onerror?.(new Event('error', { cancelable: true })));
      }
    }
    vi.stubGlobal('Worker', Broken);
    const { field } = await paste(file);
    expect(await screen.findByText(/part that reads files didn’t load/)).toBeInTheDocument();
    expect(field).toHaveValue(file);
    await waitFor(() => expect(field).toHaveFocus());
  });

  it('puts focus in the field on starting again', async () => {
    const { user } = await paste(file);
    await user.click(await screen.findByRole('button', { name: 'Start again' }));
    expect(screen.getByRole('textbox', { name: 'Your Compose file' })).toHaveFocus();
  });

  it('warns before a password manager goes into a public rack', async () => {
    listApps.mockResolvedValue({
      data: {
        items: [{ ...app('vaultwarden', 'Vaultwarden'), caution: 'password-manager' }],
        nextCursor: null,
      },
    });
    const { user } = await paste('services:\n  a: {image: vaultwarden/vaultwarden}');
    const box = await screen.findByRole('checkbox', { name: /Vaultwarden/ });
    expect(screen.queryByRole('button', { name: 'Make my homelab link-only' })).not.toBeInTheDocument();
    await user.click(box);
    expect(screen.getByRole('button', { name: 'Make my homelab link-only' })).toBeInTheDocument();
  });

  it('keeps the text when the app list cannot be fetched', async () => {
    listApps.mockRejectedValue(new Error('offline'));
    const { field } = await paste(file);
    expect(await screen.findByText(/app list didn’t load/)).toBeInTheDocument();
    expect(field).toHaveValue(file);
  });
});
