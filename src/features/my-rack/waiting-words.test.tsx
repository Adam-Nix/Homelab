import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '~/components/Toasts';
import type { MyRackState, RackEdit } from '~/offline/rack-edit';
import { FinishPanel } from './FinishPanel';
import { HardwarePanel } from './HardwarePanel';
import { VisibilityPanel } from './VisibilityPanel';
import { rack, show } from './test-rack';

/** A change that can only wait, as with no connection. */
const waits: MyRackState['edit'] = () => Promise.resolve({ status: 'waiting', rack });
const queued: RackEdit[] = [{ kind: 'rack', input: { visibility: 'private', finish: 'beige' } }];
const still = /Others still see the old setting/;

describe('a change that only waits', () => {
  it.each([
    ['is stored', true, /^Saved on this device\. Others still see/],
    ['would be lost with the page', false, /^Not sent yet\. Others still see/],
  ])('says who still sees the old setting when it %s', (_, keptAfterReload, words) => {
    show((state) => <VisibilityPanel state={{ ...state, queued, keptAfterReload }} />);
    expect(screen.getByRole('status')).toHaveTextContent(words);
  });

  it('is never called saved, for visibility or finish', async () => {
    const { user } = show((state) => (
      <>
        <VisibilityPanel state={{ ...state, edit: waits }} />
        <FinishPanel state={{ ...state, edit: waits }} />
      </>
    ));
    await user.click(screen.getByRole('radio', { name: /^Private/ }));
    await user.click(screen.getByRole('radio', { name: 'Office beige' }));
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });

  it('says so of the finish for as long as it waits', () => {
    show((state) => <FinishPanel state={{ ...state, queued }} />);
    expect(screen.getByRole('status')).toHaveTextContent('Saved on this device. It will be sent later.');
  });

  it('takes the claim back when the change is turned down', async () => {
    const refuse = vi.fn().mockRejectedValue(new Error('No.'));
    const { user } = show((state) => <VisibilityPanel state={{ ...state, edit: refuse }} />);
    await user.click(screen.getByRole('radio', { name: /^Private/ }));
    expect(screen.queryByText(still)).not.toBeInTheDocument();
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });

  it('does not call hardware saved either', async () => {
    const host = { id: 'h1', kind: 'mini-pc', system: 'debian', memoryGb: 8, storageTb: null } as const;
    const { user } = show(
      (state) => (
        <ToastProvider>
          <HardwarePanel state={{ ...state, edit: waits }} />
        </ToastProvider>
      ),
      { start: { ...rack, hardware: [host] } },
    );
    await user.click(screen.getByRole('button', { name: 'Remove Debian' }));
    expect(await screen.findByText('Saved on this device. It will be sent later.')).toBeInTheDocument();
  });
});
