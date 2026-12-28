import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSyncExternalStore } from 'react';
import type { AppRef } from '~/api/contract/catalogue';
import type { MyRack } from '~/api/contract/racks';
import { ApiError, problemTypes } from '~/api/errors';
import type { RackEdit } from '~/offline/rack-edit';
import { useMyRack } from '~/offline/use-my-rack';
import { parseImages } from '../compose-import/parse-images';
import { meta } from '../../routes/welcome';
import { answer, renderScreen } from '../../../tests/support/screen';
import { readDraft, readHeldDraft, saveDraft, saveHeldDraft } from '../draft/draft-rack';
import { WelcomePage } from './WelcomePage';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn() }));
vi.mock('~/offline/use-my-rack', () => ({ useMyRack: vi.fn() }));
vi.mock('~/app/route-data.server', () => ({ loadOnServer: vi.fn() }));

const app = (slug: string | null, name: string): AppRef => ({
  id: `id-${name}`,
  slug,
  name,
  summary: '',
  category: 'media',
  cable: 'blue',
  caution: null,
});
const jellyfin = app('jellyfin', 'Jellyfin');
const immich = app('immich', 'Immich');
const vaultwarden: AppRef = { ...app('vaultwarden', 'Vaultwarden'), caution: 'password-manager' };

const item = (of: AppRef) => ({
  id: `item-${of.name}`,
  app: of,
  note: '',
  addedAt: '2026-01-01T00:00:00Z',
  creditedTo: null,
});

const edit = vi.fn<(change: RackEdit) => Promise<{ status: 'saved'; rack: MyRack }>>();

function open(
  items: AppRef[] = [],
  path = '/welcome',
  save?: () => Promise<{ status: 'saved'; rack: MyRack }>,
  noted?: string,
) {
  const rack = {
    owner: { handle: 'jo', displayName: 'Jo', sample: false, bio: '', joinedAt: '2026-01-01T00:00:00Z' },
    visibility: 'public',
    finish: 'charcoal',
    hardware: [],
    items: items.map(item),
    stopped: [],
  } as unknown as MyRack;
  // Enough of the real thing: what is added shows, and an app already there is passed by.
  const listeners = new Set<() => void>();
  let now = noted ? { ...rack, items: [{ ...item(jellyfin), note: noted }] } : rack;
  const put = (of: AppRef, note = '') =>
    now.items.some((one) => one.app.id === of.id)
      ? now
      : { ...now, items: [...now.items, { ...item(of), note }] };
  edit.mockImplementation((change) => {
    if (change.kind === 'add') now = put(change.app);
    if (change.kind === 'import') for (const one of change.items) now = put(one.app, one.input.note);
    if (change.kind === 'remove')
      now = { ...now, items: now.items.filter((one) => one.id !== change.itemId) };
    if (change.kind === 'note') {
      const items = now.items.map((one) => (one.id === change.itemId ? { ...one, note: change.note } : one));
      now = { ...now, items };
    }
    listeners.forEach((listener) => listener());
    return Promise.resolve({ status: 'saved', rack: now });
  });
  if (save) edit.mockImplementation(save);
  // Only what the first run reads.
  // Like the real one, it draws the page again when the rack changes.
  vi.mocked(useMyRack).mockImplementation(function useRack() {
    const current = useSyncExternalStore(
      (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      () => now,
    );
    return { rack: current, edit } as unknown as ReturnType<typeof useMyRack>;
  });
  answer({
    listApps: () =>
      Promise.resolve({
        data: {
          items: [
            { ...jellyfin, images: ['jellyfin/jellyfin'] },
            { ...immich, images: ['immich-app/immich-server'] },
            { ...vaultwarden, images: [] },
          ],
          nextCursor: null,
        },
      }),
  });
  const view = renderScreen(<WelcomePage />, { path });
  return { ...view, user: userEvent.setup() };
}

/** The draft wherever it is, as the visitor's or held for the account. */
const stored = () => readDraft() ?? readHeldDraft('jo');
const draft = (note = '') => saveDraft({ finish: 'charcoal', items: [{ app: jellyfin, note }] });
const sentNotes = () =>
  edit.mock.calls.flatMap(([change]) =>
    change.kind === 'import' ? change.items.map((one) => one.input) : [],
  );

/** jsdom has no workers, so this one runs the same parser in place. */
class InlineWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  terminate = vi.fn();
  postMessage(text: string) {
    queueMicrotask(() => this.onmessage?.({ data: parseImages(text) }));
  }
}

async function paste(user: ReturnType<typeof userEvent.setup>) {
  vi.stubGlobal('Worker', InlineWorker);
  await user.click(await screen.findByRole('button', { name: 'Paste a compose file' }));
  await user.click(await screen.findByRole('textbox', { name: 'Your Compose file' }));
  await user.paste(
    'services:\n  a:\n    image: jellyfin/jellyfin\n  b:\n    image: ghcr.io/immich-app/immich-server',
  );
  await user.click(screen.getByRole('button', { name: 'Find my apps' }));
  await user.click(await screen.findByRole('button', { name: 'Tick all' }));
}

describe('first run', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
  });

  it('adds an app as it is pressed', async () => {
    const { user } = open();
    await user.click(await screen.findByRole('button', { name: 'Immich' }));
    expect(edit.mock.calls[0]?.[0]).toMatchObject({ kind: 'add', input: { appId: 'id-Immich' } });
  });

  it('announces what was just done together with the count it led to', async () => {
    const { user } = open();
    const immichButton = await screen.findByRole('button', { name: 'Immich' });
    const said = () => screen.getAllByRole('status').map((region) => region.textContent);
    await user.click(immichButton);
    expect(said()).toContain('Immich added to your homelab. 1 app in your homelab.');
    await user.click(immichButton);
    expect(said()).toContain('Immich taken out. 0 apps in your homelab.');
    // The count on screen is in no live region, so it cannot be read with the last action.
    expect(screen.getByText('0 apps in your homelab.')).not.toHaveAttribute('role');
  });

  it('closes the compose box once its apps are in, and says how many', async () => {
    const { user } = open();
    await paste(user);
    await user.click(screen.getByRole('button', { name: 'Add 2 apps' }));
    const said = await screen.findByText('2 apps added to your homelab.');
    expect(said.closest('[tabindex]')).toHaveFocus();
    expect(screen.queryByRole('heading', { name: 'Nothing new to add' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start again' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Paste a compose file' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('keeps the ticks when the apps are refused', async () => {
    const { user } = open([], '/welcome', () =>
      Promise.reject(new ApiError({ type: 'about:blank', title: 'x', status: 500 })),
    );
    await paste(user);
    await user.click(screen.getByRole('button', { name: 'Add 2 apps' }));
    expect(await screen.findByText(/That didn’t work on our side/)).toBeVisible();
    expect(screen.getByRole('checkbox', { name: /Immich/ })).toBeChecked();
    expect(screen.queryByText(/added to your homelab/)).not.toBeInTheDocument();
  });

  it('takes every press while an earlier one is still being saved', async () => {
    const { user } = open([], '/welcome', () => new Promise(() => undefined));
    await user.click(await screen.findByRole('button', { name: 'Immich' }));
    await user.click(screen.getByRole('button', { name: 'Jellyfin' }));
    expect(edit.mock.calls.map(([change]) => change)).toMatchObject([
      { kind: 'add', input: { appId: 'id-Immich' } },
      { kind: 'add', input: { appId: 'id-Jellyfin' } },
    ]);
    expect(screen.getByRole('button', { name: 'Immich' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Jellyfin' })).toHaveAttribute('aria-busy', 'true');
  });

  it('says which app’s change was refused, also after the step is left', async () => {
    let refuse: () => void = () => undefined;
    const slow = new Promise<{ status: 'saved'; rack: MyRack }>((_, reject) => {
      refuse = () => reject(new ApiError({ type: 'about:blank', title: 'x', status: 500 }));
    });
    const { user } = open([], '/welcome', () => slow);
    await user.click(await screen.findByRole('button', { name: 'Immich' }));
    await user.click(screen.getByRole('button', { name: 'Skip this step' }));
    await act(() => {
      refuse();
      return Promise.resolve();
    });
    expect(screen.getByText('The change to Immich wasn’t saved.')).toBeVisible();
  });

  it('does not take out an app that was in the rack already', async () => {
    const { user } = open([jellyfin]);
    const unit = await screen.findByRole('button', { name: /Jellyfin.*Already in your homelab/ });
    expect(unit).toHaveAttribute('aria-disabled', 'true');
    await user.click(unit);
    expect(edit).not.toHaveBeenCalled();
  });

  it('carries the draft from the home page in once, then removes it', async () => {
    saveDraft({ finish: 'charcoal', items: [{ app: app(null, 'My thing'), note: 'Mine.' }] });
    open();
    expect(await screen.findByText('We added the 1 app you picked before signing up.')).toBeVisible();
    expect(sentNotes()).toEqual([
      { custom: { name: 'My thing', category: 'media' }, acceptPrivacyWarning: true, note: 'Mine.' },
    ]);
    expect(stored()).toBeNull();
  });

  it('sends the draft once when the step is left and come back to meanwhile', async () => {
    draft();
    let finish: () => void = () => undefined;
    const slow = new Promise<{ status: 'saved'; rack: MyRack }>((resolve) => {
      finish = () => resolve({ status: 'saved', rack: {} as MyRack });
    });
    const { user } = open([], '/welcome', () => slow);
    await user.click(await screen.findByRole('button', { name: 'Skip this step' }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await act(() => {
      finish();
      return Promise.resolve();
    });
    expect(edit).toHaveBeenCalledTimes(1);
  });

  it('never accepts a warning on a retry, and lets the note be changed', async () => {
    draft('Reach it on 192.168.1.10');
    const { user } = open();
    const note = await screen.findByRole('textbox', { name: 'Note for Jellyfin' });
    expect(screen.getByRole('alert')).toHaveTextContent('aren’t in your homelab yet');
    await user.click(screen.getByRole('button', { name: 'Try adding them again' }));
    expect(edit).not.toHaveBeenCalled();
    await user.clear(note);
    await user.type(note, 'In the hall');
    await user.click(screen.getByRole('button', { name: 'Try adding them again' }));
    expect(sentNotes()).toEqual([{ appId: 'id-Jellyfin', note: 'In the hall' }]);
    expect(await screen.findByText(/^We added the 1 app/)).toBeVisible();
    expect(document.activeElement).toHaveTextContent(/^We added the 1 app/);
  });

  it('saves a private-looking note only when told to', async () => {
    draft('Reach it on 192.168.1.10');
    const { user } = open();
    await user.click(await screen.findByRole('button', { name: 'Save the notes as they are' }));
    expect(sentNotes()).toEqual([
      { appId: 'id-Jellyfin', acceptPrivacyWarning: true, note: 'Reach it on 192.168.1.10' },
    ]);
  });

  it('writes the note onto a held app that was picked in the meantime', async () => {
    draft('Reach it on 192.168.1.10');
    const { user } = open();
    await user.click(await screen.findByRole('button', { name: 'Jellyfin' }));
    await user.click(screen.getByRole('button', { name: 'Save the notes as they are' }));
    expect(edit).toHaveBeenLastCalledWith({
      kind: 'note',
      itemId: 'item-Jellyfin',
      note: 'Reach it on 192.168.1.10',
      acceptPrivacyWarning: true,
    });
    expect(stored()).toBeNull();
  });

  it('shows a note its app had no room for, and can use it', async () => {
    saveDraft({ finish: 'charcoal', items: [{ app: jellyfin, note: 'Typed before' }] });
    open([], '/welcome', undefined, 'Written since');
    expect(await screen.findByText(/^Jellyfin kept the note it had/)).toBeVisible();
    expect(screen.getByText('You typed: Typed before')).toBeVisible();
    expect(stored()).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Use the typed note for Jellyfin' }));
    expect(edit).toHaveBeenLastCalledWith({
      kind: 'note',
      itemId: 'item-Jellyfin',
      note: 'Typed before',
      acceptPrivacyWarning: true,
    });
    expect(stored()).toBeNull();
    expect(screen.queryByText(/kept the note it had/)).not.toBeInTheDocument();
    expect(document.activeElement).toHaveTextContent(/^We added the 1 app/);
  });

  it('says what is true after a reload when a private note’s app has a note already', async () => {
    draft('Reach it on 192.168.1.10');
    open([], '/welcome', undefined, 'Written since');
    expect(await screen.findByText(/^Jellyfin kept the note it had/)).toBeVisible();
    expect(screen.queryByText(/aren’t in your homelab yet/)).not.toBeInTheDocument();
    expect(screen.getByText(/This looks like it has a network address/)).toBeVisible();
    expect(edit).not.toHaveBeenCalled();
  });

  it('says the apps are in when only a private note is still out', async () => {
    draft('Reach it on 192.168.1.10');
    open([jellyfin]);
    expect(await screen.findByText(/^Your apps are in your homelab\./)).toBeVisible();
    expect(screen.queryByText(/aren’t in your homelab yet/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Leave the notes off' }));
    expect(edit).not.toHaveBeenCalled();
    expect(stored()).toBeNull();
  });

  it('can let the typed note go', async () => {
    draft('Typed before');
    open([], '/welcome', undefined, 'Written since');
    await userEvent.click(await screen.findByRole('button', { name: 'Let the typed note for Jellyfin go' }));
    // The app was there already, so nothing is sent for it.
    expect(edit).not.toHaveBeenCalled();
    expect(stored()).toBeNull();
  });

  it('does not offer one person’s draft to the next', async () => {
    saveHeldDraft({ finish: 'charcoal', items: [{ app: jellyfin, note: 'Theirs' }], owner: 'someone-else' });
    open();
    await screen.findByRole('button', { name: 'Jellyfin' });
    expect(edit).not.toHaveBeenCalled();
    expect(readHeldDraft('someone-else')).not.toBeNull();
  });

  it('marks a held draft as this person’s', async () => {
    draft('Reach it on 192.168.1.10');
    open();
    await screen.findByRole('textbox', { name: 'Note for Jellyfin' });
    expect(readHeldDraft('jo')).not.toBeNull();
  });

  it('offers the three choices by the names the editor uses', async () => {
    open([], '/welcome?step=3');
    for (const name of [/^Public/, /^Only people with the link/, /^Private/]) {
      expect(await screen.findByRole('radio', { name })).toBeVisible();
    }
  });

  it('keeps the draft and shows the warning when the service is the one to object', async () => {
    draft('Something the service does not like');
    edit.mockRejectedValueOnce(new ApiError({ type: problemTypes.looksPrivate, title: 'x', status: 422 }));
    open();
    expect(await screen.findByRole('textbox', { name: 'Note for Jellyfin' })).toBeVisible();
    expect(stored()).not.toBeNull();
  });

  it('says the rack is public until step 3', async () => {
    const { user } = open();
    const said = 'Your homelab is public until you change that in step 3.';
    expect(screen.getByText(said)).toBeVisible();
    await user.click(screen.getByRole('button', { name: /^(Skip this step|Carry on)$/ }));
    expect(screen.getByText(said)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Skip this step' }));
    expect(screen.queryByText(said)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Who can see it' })).toHaveFocus();
  });

  it('does not show a skipped choice about who can see the rack as if it was made', async () => {
    const { user } = open([], '/welcome?step=3');
    await user.click(screen.getByRole('radio', { name: /^Private/ }));
    await user.click(screen.getByRole('button', { name: 'Skip this step' }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('radio', { name: /^Public/ })).toBeChecked();
    expect(edit).not.toHaveBeenCalled();
  });

  it('puts focus on the first hardware field that is wrong', async () => {
    const { user } = open([], '/welcome?step=2');
    await user.type(screen.getByRole('textbox', { name: /Memory/ }), 'lots');
    await user.click(screen.getByRole('button', { name: 'Save and carry on' }));
    expect(screen.getByRole('textbox', { name: /Memory/ })).toHaveFocus();
    expect(edit).not.toHaveBeenCalled();
  });

  it.each([
    ['/@ada?app=jellyfin', 'Back to @ada'],
    ['/apps/jellyfin', 'Back to where you were'],
  ])('keeps %s through the steps and offers it at the end', async (next, label) => {
    const { user } = open([], `/welcome?next=${encodeURIComponent(next)}`);
    await user.click(screen.getByRole('button', { name: /^(Skip this step|Carry on)$/ }));
    await user.click(screen.getByRole('button', { name: 'Skip this step' }));
    await user.click(screen.getByRole('button', { name: 'Skip this step' }));
    expect(screen.getByRole('link', { name: label })).toHaveAttribute('href', next);
  });

  it.each([
    '',
    '?next=%2F%2Felsewhere.example',
    '?next=https%3A%2F%2Felsewhere.example',
    '?next=%2Fmy-homelab',
  ])('offers no way back for %j', async (search) => {
    open([], `/welcome?step=4&${search.slice(1)}`);
    expect(await screen.findByRole('link', { name: 'Go to your homelab' })).toBeVisible();
    expect(screen.queryByRole('link', { name: /^Back to/ })).not.toBeInTheDocument();
  });

  it.each([
    ['', 'Your apps'],
    ['?step=3', 'Who can see it'],
  ])('titles %j after its step', (search, step) => {
    // Only the address matters to the title.
    const args = { location: { search } } as unknown as Parameters<typeof meta>[0];
    expect(meta(args)[0]?.title).toMatch(new RegExp(`^${step} · Set up your homelab · `));
  });
});

describe('listing a password manager in public during the first run', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
  });

  const note = 'Vaultwarden: Your homelab is public';
  const notes = () =>
    [...document.querySelectorAll('[aria-live="polite"]')].filter((one) => one.textContent.startsWith(note));
  const linkOnly = () => screen.getByRole('button', { name: 'Make my homelab link-only' });

  it('says so once when it is pressed in the grid, and can make the rack link-only', async () => {
    const { user } = open();
    const pick = await screen.findByRole('button', { name: 'Vaultwarden' });
    expect(notes()).toHaveLength(0);
    await user.click(pick);
    expect(notes()).toHaveLength(1);
    await user.click(linkOnly());
    expect(edit).toHaveBeenLastCalledWith({ kind: 'rack', input: { visibility: 'link' } });
  });

  it('says so where the visibility is chosen, only while public is chosen', async () => {
    const { user } = open([vaultwarden], '/welcome?step=3');
    expect(notes()).toHaveLength(1);
    await user.click(screen.getByRole('radio', { name: /^Private/ }));
    expect(notes()).toHaveLength(0);
    await user.click(screen.getByRole('radio', { name: /^Public/ }));
    await user.click(linkOnly());
    expect(edit).toHaveBeenLastCalledWith({ kind: 'rack', input: { visibility: 'link' } });
  });
});
