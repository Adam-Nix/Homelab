import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { createRoutesStub } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { MyRack, RackItem } from '~/api/contract/racks';
import type { MyRackState, RackEdit } from '~/offline/rack-edit';
import { EditorPage } from './EditorPage';
import { moveTo } from './move';

vi.mock('~/api/browser-client', () => ({
  browserApi: () =>
    Promise.resolve({
      listApps: () => Promise.resolve({ data: { items: [], nextCursor: null } }),
      getInvite: () => Promise.reject(new Error('not needed')),
    }),
}));

const item = (name: string): RackItem => ({
  id: `itm_${name}`,
  app: {
    id: `app_${name}`,
    slug: name.toLowerCase(),
    name,
    summary: '',
    category: 'media',
    cable: 'blue',
    caution: null,
  },
  note: '',
  addedAt: '2026-01-01T00:00:00Z',
  creditedTo: null,
});

const rack: MyRack = {
  owner: { handle: 'ada', displayName: 'Ada', sample: true, bio: '', joinedAt: '2026-01-01T00:00:00Z' },
  visibility: 'public',
  finish: 'charcoal',
  hardware: [],
  items: [item('Alpha'), item('Bravo'), item('Charlie')],
  stopped: [],
  changes: [],
  followers: 0,
  updatedAt: '2026-01-01T00:00:00Z',
  viewer: {
    isOwner: true,
    isFollowing: false,
    isMuted: false,
    isBlocked: false,
    wantedAppIds: [],
    ownAppIds: [],
  },
  linkKey: 'k',
};

/** Just enough of the service's rules for the edits these tests make. */
function apply(before: MyRack, edit: RackEdit): MyRack {
  if (edit.kind === 'reorder') {
    const items = edit.itemIds.flatMap((id) => before.items.find((one) => one.id === id) ?? []);
    return { ...before, items };
  }
  if (edit.kind === 'remove') {
    const gone = before.items.find((one) => one.id === edit.itemId);
    if (!gone) return before;
    const stopped = { id: 'stp_1', app: gone.app, reason: null, note: '', movedTo: null };
    return {
      ...before,
      items: before.items.filter((one) => one !== gone),
      stopped: [{ ...stopped, stoppedAt: '2026-02-01T00:00:00Z' }],
    };
  }
  if (edit.kind === 'restore') {
    const back = item(before.stopped[0]?.app.name ?? '');
    const at = before.items.findIndex((one) => one.id > back.id);
    const items = moveTo([...before.items, back], before.items.length, at < 0 ? 9 : at);
    return { ...before, items, stopped: [] };
  }
  return before;
}

const edits = vi.fn();

function Harness({ start }: { start: MyRack }) {
  const [current, setCurrent] = useState(start);
  const state: MyRackState = {
    rack: current,
    savedAt: null,
    waiting: 2,
    syncing: false,
    conflict: null,
    refused: [],
    dismissRefusal: () => undefined,
    signInNeeded: false,
    keptAfterReload: true,
    edit: (edit) => {
      edits(edit);
      const next = apply(current, edit);
      setCurrent(next);
      return Promise.resolve({ status: 'saved', rack: next });
    },
    resolveConflict: () => Promise.resolve(),
  };
  return <EditorPage state={state} />;
}

function open(start = rack) {
  const Stub = createRoutesStub([{ path: '/', Component: () => <Harness start={start} /> }]);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Stub />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const button = (name: string) => screen.getByRole('button', { name });

describe('the rack editor', () => {
  it('moves an app, says where it went and keeps focus on a working button', async () => {
    const user = open();
    await user.click(button('Move Bravo up'));
    expect(screen.getByText('Bravo, now 1 of 3')).toBeInTheDocument();
    // "Up" does nothing at the top, so focus goes to "down".
    await waitFor(() => expect(button('Move Bravo down')).toHaveFocus());
    expect(button('Move Bravo up')).toHaveAttribute('aria-disabled', 'true');
    await user.click(button('Move Charlie to the top'));
    expect(screen.getByText('Charlie, now 1 of 3')).toBeInTheDocument();
  });

  it('takes an app out at once, asks why, and can undo', async () => {
    const user = open();
    await user.click(button('Take Bravo out'));
    const question = screen.getByRole('heading', { name: 'Why did you stop using Bravo?' });
    expect(question).toHaveFocus();
    await user.click(button('Undo'));
    expect(edits).toHaveBeenLastCalledWith({ kind: 'restore', stoppedId: 'stp_1' });
    expect(screen.queryByRole('heading', { name: /Why did you stop/ })).not.toBeInTheDocument();
  });

  it('saves a reason only when asked', async () => {
    const user = open();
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

  it('keeps an unsaved note when the drawer is closed and opened again', async () => {
    const user = open();
    const unit = button('Alpha, media, 1 of 3');
    await user.click(unit);
    await user.type(screen.getByRole('textbox', { name: 'Why I run it' }), 'Half a thought');
    await user.click(button('Close'));
    await user.click(unit);
    expect(screen.getByRole('textbox', { name: 'Why I run it' })).toHaveValue('Half a thought');
  });

  it('says how many changes are waiting', () => {
    open();
    expect(screen.getByText('2 changes waiting to be sent')).toBeInTheDocument();
  });

  it('points an empty rack to adding and importing', () => {
    open({ ...rack, items: [] });
    expect(screen.getByRole('heading', { name: 'Nothing in your rack yet' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Add an app' })).toHaveLength(2);
  });
});
