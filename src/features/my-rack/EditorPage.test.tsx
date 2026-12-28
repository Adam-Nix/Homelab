import { QueryClient } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { RackItem } from '~/api/contract/racks';
import type { MyRackState, RackEdit } from '~/offline/rack-edit';
import { ToastProvider } from '~/components/Toasts';
import { EditorPage } from './EditorPage';
import { apply, edits, item, rack, show } from './test-rack';

const listApps = vi.hoisted(() => vi.fn());
listApps.mockResolvedValue({ data: { items: [], nextCursor: null } });
vi.mock('~/api/browser-client', () => ({
  browserApi: () =>
    Promise.resolve({
      listApps,
      getInvite: () => Promise.reject(new Error('not needed')),
    }),
}));

const open = (options: Parameters<typeof show>[1] = {}) =>
  show((state) => <EditorPage state={state} />, options);

const button = (name: string) => screen.getByRole('button', { name });
const note = () => screen.getByRole('textbox', { name: 'Why I run it' });
const alpha = 'Alpha, media, 1 of 3';

/** The page as it looks before and after a new app is sent. */
function Synced(props: {
  state: MyRackState;
  before: RackItem[];
  after: RackItem[];
  register: (sync: () => void) => void;
}) {
  const [items, setItems] = useState(props.before);
  props.register(() => setItems(props.after));
  return <EditorPage state={{ ...props.state, rack: { ...props.state.rack, items } }} />;
}

/** The page with no connection, until `register`’s callback sends what is waiting. */
function Offline({ state, register }: { state: MyRackState; register: (send: () => void) => void }) {
  const [queued, setQueued] = useState<RackEdit[]>([]);
  register(() => setQueued([]));
  const edit: MyRackState['edit'] = (next) => {
    setQueued([next]);
    return Promise.resolve({ status: 'waiting', rack: state.rack });
  };
  return <EditorPage state={{ ...state, queued, edit }} />;
}

describe('a rack that a moderator has hidden', () => {
  const notice = /A moderator has hidden your homelab. Only you can see it./;

  it('says so to its owner', async () => {
    open({ start: { ...rack, hidden: true } });
    expect(await screen.findByText(notice)).toBeInTheDocument();
  });

  it('says nothing otherwise', () => {
    open();
    expect(screen.queryByText(notice)).not.toBeInTheDocument();
  });
});

describe('the rack editor', () => {
  it('keeps the move buttons away until the order is being changed', async () => {
    const { user } = open();
    expect(screen.queryByRole('button', { name: 'Move Bravo up' })).not.toBeInTheDocument();
    await user.click(button('Change order'));
    expect(button('Move Bravo up')).toBeInTheDocument();
    await user.click(button('Done'));
    expect(screen.queryByRole('button', { name: 'Move Bravo up' })).not.toBeInTheDocument();
  });

  it('moves an app, says where it went and keeps focus on a working button', async () => {
    const { user } = open();
    await user.click(button('Change order'));
    await user.click(button('Move Bravo up'));
    expect(screen.getByText('Bravo, now 1 of 3')).toBeInTheDocument();
    // "Up" does nothing at the top, so focus goes to "down".
    await waitFor(() => expect(button('Move Bravo down')).toHaveFocus());
    expect(button('Move Bravo up')).toHaveAttribute('aria-disabled', 'true');
    await user.click(button('Move Charlie to the top'));
    expect(screen.getByText('Charlie, now 1 of 3')).toBeInTheDocument();
  });

  it('scrolls with the moved row, so the pressed button stays where it was', async () => {
    const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const top = this.dataset.index === undefined ? 0 : Number(this.dataset.index) * 58;
      return DOMRect.fromRect({ y: top, height: 58 });
    });
    const { user } = open();
    await user.click(button('Change order'));
    await user.click(button('Move Charlie up'));
    expect(scrollBy).toHaveBeenCalledExactlyOnceWith(0, -58);
    vi.restoreAllMocks();
  });

  it('takes an app out from its drawer, asks why with Undo first, and can undo', async () => {
    const shown = vi.fn();
    HTMLElement.prototype.scrollIntoView = shown;
    const { user } = open();
    await user.click(button('Bravo, media, 2 of 3'));
    await user.click(button('Take Bravo out'));
    const question = screen.getByRole('heading', { name: 'Why did you stop using Bravo?' });
    expect(question).toHaveFocus();
    expect(shown).toHaveBeenCalledWith({ block: 'nearest' });
    const undo = button('Undo');
    const reason = screen.getByRole('combobox', { name: 'Reason' });
    expect(undo.compareDocumentPosition(reason) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(undo);
    expect(edits).toHaveBeenLastCalledWith({ kind: 'restore', stoppedId: 'stp_1' });
    expect(screen.queryByRole('heading', { name: /Why did you stop/ })).not.toBeInTheDocument();
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
  });

  it('saves a reason only when asked', async () => {
    const { user } = open();
    await user.click(button(alpha));
    await user.click(button('Take Alpha out'));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Reason' }), 'too-heavy');
    await user.click(button('Save reason'));
    expect(edits).toHaveBeenLastCalledWith(
      expect.objectContaining({
        kind: 'reason',
        input: expect.objectContaining({ reason: 'too-heavy', movedToAppId: null }) as unknown,
      }),
    );
  });

  it('opens the drawer without moving the page', async () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    const { user } = open();
    await user.click(button(alpha));
    const heading = screen.getByRole('heading', { name: 'Alpha' });
    expect(heading).toHaveFocus();
    expect(focus.mock.contexts.at(-1)).toBe(heading);
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
    focus.mockRestore();
  });

  it('keeps an unsaved note when the drawer is closed, and after leaving the page', async () => {
    const client = new QueryClient();
    const first = open({ client });
    await first.user.click(button(alpha));
    await first.user.type(note(), 'Half a thought');
    await first.user.click(button('Close'));
    await first.user.click(button(alpha));
    expect(note()).toHaveValue('Half a thought');
    first.unmount();

    const second = open({ client });
    await second.user.click(button(alpha));
    expect(note()).toHaveValue('Half a thought');
    second.unmount();

    // Signing out clears the query cache, and the drafts with it.
    client.clear();
    const third = open({ client });
    await third.user.click(button(alpha));
    expect(note()).toHaveValue('');
  });

  it('keeps what is typed while a note is being saved', async () => {
    let finish: () => void = () => undefined;
    const edit = () =>
      new Promise<never>((resolve) => {
        finish = () => resolve({ status: 'saved', rack } as never);
      });
    const { user } = open({ state: { edit } });
    await user.click(button(alpha));
    await user.type(note(), 'First');
    await user.click(button('Save note'));
    await user.type(note(), ' and more');
    finish();
    expect(await screen.findByText('Note saved.')).toBeInTheDocument();
    expect(note()).toHaveValue('First and more');
  });

  it('says a note will be sent later only for as long as one is waiting', async () => {
    let send: () => void = () => undefined;
    const { user } = show((state) => <Offline state={state} register={(go) => (send = go)} />);
    await user.click(button(alpha));
    await user.type(note(), 'Later');
    await user.click(button('Save note'));
    const later = /will be sent later/;
    expect(await screen.findByText(later)).toBeInTheDocument();
    act(() => send());
    expect(screen.queryByText(later)).not.toBeInTheDocument();
  });

  it('keeps a new app’s drawer and draft when it gets its real id', async () => {
    const local = { ...item('Own'), id: 'local-1' };
    local.app = { ...local.app, id: 'own-local-1', slug: null };
    const real = { ...local, id: 'itm_9', app: { ...local.app, id: 'app_9' } };
    let sync: () => void = () => undefined;
    const { user } = show((state) => (
      <Synced state={state} before={[local]} after={[real]} register={(go) => (sync = go)} />
    ));
    await user.click(button('Own, media, 1 of 1'));
    await user.type(note(), 'Mine');
    act(() => sync());
    expect(screen.getByRole('heading', { name: 'Own' })).toBeInTheDocument();
    expect(note()).toHaveValue('Mine');
  });

  it('offers adding and importing once on an empty rack, without a second picture of one', () => {
    open({ start: { ...rack, items: [] } });
    expect(screen.getByRole('heading', { name: 'Nothing in your homelab yet' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Add an app' })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: 'Import from Compose' })).toHaveLength(1);
  });

  it('warns about a password manager once one is added, not while it is only suggested', async () => {
    const { app } = item('Vaultwarden');
    listApps.mockResolvedValueOnce({
      data: { items: [{ ...app, caution: 'password-manager', images: [] }], nextCursor: null },
    });
    const { user } = open({ start: { ...rack, items: [] } });
    const suggestion = await screen.findByRole('button', { name: 'Add Vaultwarden' });
    expect(screen.queryByText(/password manager/)).not.toBeInTheDocument();
    await user.click(suggestion);
    expect(await screen.findByText(/password manager/)).toBeInTheDocument();
  });

  it('starts each button in the stopped list with the words on it', () => {
    const start = apply(rack, { kind: 'remove', itemId: 'itm_Alpha' });
    open({ start });
    expect(button('Put it back: Alpha')).toHaveTextContent('Put it back');
  });

  it('says that an app was put back', async () => {
    const start = apply(rack, { kind: 'remove', itemId: 'itm_Alpha' });
    const { user } = show(
      (state) => (
        <ToastProvider>
          <EditorPage state={state} />
        </ToastProvider>
      ),
      { start },
    );
    await user.click(button('Put it back: Alpha'));
    expect(await screen.findByText('Alpha is back in your homelab.')).toBeInTheDocument();
  });

  it('follows the reason form and the forget question with focus, and back again', async () => {
    const { user } = open({ start: apply(rack, { kind: 'remove', itemId: 'itm_Alpha' }) });
    await user.click(button('Edit reason for Alpha'));
    expect(screen.getByRole('combobox', { name: 'Reason' })).toHaveFocus();
    await user.click(button('Cancel'));
    expect(button('Edit reason for Alpha')).toHaveFocus();
    await user.click(button('Forget Alpha'));
    expect(button('Keep it')).toHaveFocus();
    await user.click(button('Keep it'));
    expect(button('Forget Alpha')).toHaveFocus();
  });

  it('follows the new private link question with focus', async () => {
    const { user } = open({ start: { ...rack, visibility: 'link' } });
    await user.click(button('Make a new private link'));
    expect(button('Keep this one')).toHaveFocus();
    await user.click(button('Keep this one'));
    expect(button('Make a new private link')).toHaveFocus();
  });

  it('warns about a password manager when the rack is switched to public', async () => {
    const guarded = item('Vault');
    guarded.app.caution = 'password-manager';
    const { user } = open({ start: { ...rack, visibility: 'private', items: [guarded] } });
    expect(screen.queryByRole('button', { name: 'Make my homelab link-only' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Public/ }));
    expect(button('Make my homelab link-only')).toBeInTheDocument();
  });

  it('puts focus on the first field with a mistake', async () => {
    const { user } = open();
    await user.click(button('Add a machine'));
    await user.type(screen.getByRole('textbox', { name: /Memory/ }), 'lots');
    await user.click(button('Save machine'));
    await waitFor(() => expect(screen.getByRole('textbox', { name: /Memory/ })).toHaveFocus());
  });

  describe('with two machines', () => {
    const machine = { kind: 'mini-pc', system: 'debian', memoryGb: null, storageTb: null } as const;
    const nas = { ...machine, id: 'hw_nas', name: 'NAS' };
    const pi = { ...machine, id: 'hw_pi', name: 'Attic Pi' };
    const [alpha, bravo, charlie] = rack.items.map((one) => ({ ...one, hostId: null as string | null }));
    if (!alpha || !bravo || !charlie) throw new Error('No apps.');

    it('stays one rack until an app is put on a machine', async () => {
      const { user } = open({ start: { ...rack, hardware: [nas, pi] } });
      expect(screen.queryByRole('heading', { name: /Attic Pi/ })).not.toBeInTheDocument();
      await user.click(button('Choose apps on Attic Pi'));
      expect(screen.getByRole('checkbox', { name: 'Alpha' })).toHaveFocus();
      await user.click(screen.getByRole('checkbox', { name: 'Bravo' }));
      await user.click(button('Save apps'));
      // With two machines, what is not on the one is on the other.
      expect(edits).toHaveBeenLastCalledWith({
        kind: 'place',
        places: [
          { itemId: alpha.id, hostId: 'hw_nas' },
          { itemId: bravo.id, hostId: 'hw_pi' },
          { itemId: charlie.id, hostId: 'hw_nas' },
        ],
      });
      expect(await screen.findByRole('region', { name: 'NAS 2 apps' })).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Attic Pi 1 app' })).toBeInTheDocument();
    });

    it('moves one app from its drawer, and keeps apart what is on no machine', async () => {
      const { user } = open({
        start: { ...rack, hardware: [nas, pi], items: [{ ...alpha, hostId: 'hw_nas' }, bravo, charlie] },
      });
      expect(screen.getByRole('region', { name: 'No machine given 2 apps' })).toBeInTheDocument();
      await user.click(button('Bravo, media, 1 of 2'));
      await user.selectOptions(screen.getByRole('combobox', { name: 'Runs on' }), 'Attic Pi');
      expect(edits).toHaveBeenLastCalledWith({
        kind: 'place',
        places: [{ itemId: bravo.id, hostId: 'hw_pi' }],
      });
    });

    it('asks nothing about machines while there is one', async () => {
      const { user } = open({ start: { ...rack, hardware: [nas] } });
      expect(screen.queryByRole('button', { name: /^Choose apps/ })).not.toBeInTheDocument();
      await user.click(button('Bravo, media, 2 of 3'));
      expect(screen.queryByRole('combobox', { name: 'Runs on' })).not.toBeInTheDocument();
    });

    it('adds one from the button under the rack, then asks what runs on it', async () => {
      const { user } = open({ start: { ...rack, hardware: [nas] } });
      await user.click(button('Add another machine'));
      expect(screen.getByRole('combobox', { name: 'Kind of machine' })).toHaveFocus();
      await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'Attic Pi');
      await user.click(button('Save machine'));
      expect(await screen.findByRole('group', { name: 'Which apps run on Attic Pi?' })).toBeInTheDocument();
      const sent = edits.mock.lastCall?.[0];
      if (sent?.kind !== 'rack') throw new Error('No machine was sent.');
      expect(sent.input.hardware).toMatchObject([nas, { name: 'Attic Pi' }]);
      expect(sent.input.hardware?.[1]?.id).toMatch(/^[\w-]{1,64}$/);
    });
  });

  it('says that an undo put the app, or the machine, back', async () => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
    const { user } = show(
      (state) => (
        <ToastProvider>
          <EditorPage state={state} />
        </ToastProvider>
      ),
      {
        start: {
          ...rack,
          hardware: [{ id: 'hw_1', kind: 'mini-pc', system: 'proxmox', memoryGb: null, storageTb: null }],
        },
      },
    );
    await user.click(button('Bravo, media, 2 of 3'));
    await user.click(button('Take Bravo out'));
    await user.click(button('Undo'));
    expect(await screen.findByText('Bravo is back in your homelab.')).toBeInTheDocument();
    await user.click(button('Remove Proxmox'));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Proxmox is back in your homelab')).toBeInTheDocument();
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
  });
});
