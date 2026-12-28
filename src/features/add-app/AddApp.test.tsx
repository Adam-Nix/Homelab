import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MyRack } from '~/api/contract/racks';
import { edits, item, rack, show } from '~/features/my-rack/test-rack';
import type { MyRackState } from '~/offline/rack-edit';
import { AddApp } from './AddApp';

const bravo = {
  id: 'app_Bravo',
  slug: 'bravo',
  name: 'Bravo',
  images: [],
  summary: '',
  category: 'media',
  cable: 'blue',
  caution: null,
};

vi.mock('~/api/browser-client', () => ({
  browserApi: () =>
    Promise.resolve({
      listApps: () => Promise.resolve({ data: { items: [bravo], nextCursor: null } }),
    }),
}));

/** Alpha and Charlie run; Bravo was given up, with a reason. */
const stopped = {
  id: 'stp_old',
  app: item('Bravo').app,
  reason: 'too-heavy' as const,
  note: 'It ate my memory',
  movedTo: null,
  stoppedAt: '2025-01-01T00:00:00Z',
};
const start: MyRack = {
  ...rack,
  items: rack.items.filter((item) => item.app.name !== 'Bravo'),
  stopped: [stopped],
};

const open = (state?: Partial<MyRackState>) => show((all) => <AddApp state={all} />, { start, state });

type User = ReturnType<typeof open>['user'];

async function choose(user: User) {
  await user.type(await screen.findByRole('combobox', { name: 'Find an app' }, { timeout: 5000 }), 'Brav');
  await user.click(await screen.findByRole('option', { name: /Bravo/ }));
}

describe('adding an app', () => {
  it('puts the earlier "stopped using" entry back when an add is undone', async () => {
    const { user } = open();
    await choose(user);
    await user.click(screen.getByRole('button', { name: 'Add to homelab' }));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() =>
      expect(edits).toHaveBeenLastCalledWith({
        kind: 'reason',
        stoppedId: 'stp_1',
        movedTo: null,
        input: {
          reason: 'too-heavy',
          note: 'It ate my memory',
          movedToAppId: null,
          acceptPrivacyWarning: true,
        },
      }),
    );
  });

  it('keeps focus on the page through adding, undoing and going back', async () => {
    const { user } = open();
    await choose(user);
    await user.click(screen.getByRole('button', { name: 'Choose another' }));
    expect(screen.getByRole('combobox', { name: 'Find an app' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: /Type it in/ }));
    await user.click(screen.getByRole('button', { name: 'Back to search' }));
    expect(screen.getByRole('combobox', { name: 'Find an app' })).toHaveFocus();
  });

  it('puts focus on the name when it is missing', async () => {
    const { user } = open();
    await user.click(await screen.findByRole('button', { name: /Type it in/ }));
    const name = screen.getByRole('textbox', { name: 'Name' });
    await user.click(screen.getByRole('button', { name: 'Use this app' }));
    await waitFor(() => expect(name).toHaveFocus());
  });
});
