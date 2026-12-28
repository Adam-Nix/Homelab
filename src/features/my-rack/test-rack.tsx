import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { createRoutesStub } from 'react-router';
import { vi } from 'vitest';
import type { MyRack, RackItem } from '~/api/contract/racks';
import type { MyRackState, RackEdit } from '~/offline/rack-edit';
import { machinesFrom } from '~/rules/machines';
import { moveTo } from './move';

/** A rack and a stand-in for `useMyRack`, for the tests of the screens that change a rack. */
export const item = (name: string): RackItem => ({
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

export const rack: MyRack = {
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
export function apply(before: MyRack, edit: RackEdit): MyRack {
  if (edit.kind === 'reorder') {
    const items = edit.itemIds.flatMap((id) => before.items.find((one) => one.id === id) ?? []);
    return { ...before, items };
  }
  if (edit.kind === 'add') {
    // As the service does, adding an app again drops its old "stopped using" entry.
    return {
      ...before,
      items: [{ ...item(edit.app.name), app: edit.app }, ...before.items],
      stopped: before.stopped.filter((one) => one.app.id !== edit.app.id),
    };
  }
  if (edit.kind === 'rack') {
    const { visibility = before.visibility, hardware } = edit.input;
    return {
      ...before,
      visibility,
      hardware: hardware ? machinesFrom(hardware, before.hardware, () => 'hw_new') : before.hardware,
    };
  }
  if (edit.kind === 'place') {
    const on = new Map(edit.places.map((one) => [one.itemId, one.hostId]));
    const items = before.items.map((one) => ({ ...one, hostId: on.get(one.id) ?? one.hostId }));
    return { ...before, items };
  }
  if (edit.kind === 'note') {
    const items = before.items.map((one) => (one.id === edit.itemId ? { ...one, note: edit.note } : one));
    return { ...before, items };
  }
  if (edit.kind === 'remove') {
    const gone = before.items.find((one) => one.id === edit.itemId);
    if (!gone) return before;
    const stopped = { id: 'stp_1', app: gone.app, reason: null, note: '', movedTo: null };
    return {
      ...before,
      items: before.items.filter((one) => one !== gone),
      stopped: [{ ...stopped, stoppedAt: '2026-02-01T00:00:00Z' }, ...before.stopped],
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

/** Every edit a screen asks for. */
export const edits = vi.fn<(edit: RackEdit) => void>();

interface Options {
  start?: MyRack;
  state?: Partial<MyRackState>;
  client?: QueryClient;
}

function Harness({ screen, start = rack, state: given }: Options & { screen: Screen }) {
  const [current, setCurrent] = useState(start);
  const state: MyRackState = {
    rack: current,
    savedAt: null,
    waiting: 0,
    syncing: false,
    conflict: null,
    refused: [],
    dismissRefusal: () => undefined,
    signInNeeded: false,
    keptAfterReload: true,
    queued: [],
    edit: (edit) => {
      edits(edit);
      const next = apply(current, edit);
      setCurrent(next);
      return Promise.resolve({ status: 'saved', rack: next });
    },
    resolveConflict: () => Promise.resolve(),
    ...given,
  };
  return screen(state);
}

type Screen = (state: MyRackState) => ReactNode;

export function show(screen: Screen, options: Options = {}) {
  const Stub = createRoutesStub([{ path: '/', Component: () => <Harness {...options} screen={screen} /> }]);
  const view = render(
    <QueryClientProvider client={options.client ?? new QueryClient()}>
      <Stub />
    </QueryClientProvider>,
  );
  return { ...view, user: userEvent.setup() };
}
