import { act, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MyRackState, Refusal } from '~/offline/rack-edit';
import { SyncStatus } from './SyncStatus';
import { rack, show } from './test-rack';

const open = (state: Partial<MyRackState>) => show((all) => <SyncStatus state={all} />, { state });
const problem = { type: 'about:blank', title: 'No', status: 422 };

const refusal: Refusal = {
  key: 'one',
  message: 'Not saved: your note on Alpha. That looks like a password.',
  edit: { kind: 'note', itemId: 'itm_Alpha', note: 'words I typed' },
  alsoDropped: [
    {
      key: 'two',
      edit: { kind: 'reason', stoppedId: 'stp_1', input: { reason: null, note: 'and these too' } },
    },
  ],
  problem,
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('SyncStatus', () => {
  it('shows a refused change with the words it carried, until dismissed', async () => {
    const dismiss = vi.fn();
    const { user } = open({ refused: [refusal], dismissRefusal: dismiss });
    expect(screen.getByText(refusal.message)).toBeInTheDocument();
    expect(screen.getByText('words I typed')).toBeInTheDocument();
    expect(screen.getByText('and these too')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(dismiss).toHaveBeenCalledWith('one');
    expect(screen.getByRole('status')).toHaveTextContent('Message dismissed.');
    expect(screen.getByRole('status')).toHaveFocus();
  });

  it('links to signing in when changes wait for it', () => {
    open({ signInNeeded: true });
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in?next=%2F');
  });

  it('warns when changes would not survive closing the page', () => {
    open({ keptAfterReload: false });
    expect(screen.getByText(/can’t store changes/)).toBeInTheDocument();
  });

  it('mentions a waiting change only after about a second', () => {
    vi.useFakeTimers();
    open({ waiting: 1 });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(screen.getByRole('status')).toHaveTextContent('1 change waiting to be sent');
  });

  it('mentions it at once when offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    open({ waiting: 2 });
    expect(screen.getByRole('status')).toHaveTextContent('2 changes waiting to be sent');
  });

  function Retrying() {
    const [sent, setSent] = useState({ waiting: 1, syncing: false });
    return (
      <>
        <button onClick={() => setSent({ waiting: 1, syncing: true })}>retry</button>
        <button onClick={() => setSent({ waiting: 1, syncing: false })}>fail</button>
        <button onClick={() => setSent({ waiting: 2, syncing: false })}>another</button>
        <button onClick={() => setSent({ waiting: 0, syncing: false })}>through</button>
        <Told {...sent} />
      </>
    );
  }
  let Told: (sent: Pick<MyRackState, 'waiting' | 'syncing'>) => React.ReactNode;

  it('says once that a change waits, and then that it was sent', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const { user } = show((state) => {
      Told = (sent) => <SyncStatus state={{ ...state, ...sent }} />;
      return <Retrying />;
    });
    const line = screen.getByRole('status');
    const press = (name: string) => user.click(screen.getByRole('button', { name }));
    expect(line).toHaveTextContent('1 change waiting to be sent');
    await press('retry');
    expect(line).toHaveTextContent('1 change waiting to be sent');
    await press('fail');
    await press('another');
    expect(line).toHaveTextContent('2 changes waiting to be sent');
    await press('through');
    expect(line).toHaveTextContent('Your changes were sent.');
  });

  it('says nothing about sending when nothing was said to be waiting', () => {
    open({ waiting: 0 });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('moves focus to the status line once a version is kept', async () => {
    function Clash({ state }: { state: MyRackState }) {
      const [conflict, setConflict] = useState<MyRackState['conflict']>({ mine: rack, theirs: rack });
      const resolveConflict = () => {
        setConflict(null);
        return Promise.resolve();
      };
      return <SyncStatus state={{ ...state, conflict, resolveConflict }} />;
    }
    const { user } = show((state) => <Clash state={state} />);
    await user.click(await screen.findByRole('button', { name: 'Keep this device’s' }));
    expect(screen.getByText('Your choice is made.')).toHaveFocus();
  });

  it('copes with a clash while changes still wait, and says so', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    open({ waiting: 1, conflict: { mine: rack, theirs: rack } });
    expect(await screen.findByRole('button', { name: 'Keep this device’s' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('1 change waiting to be sent');
  });

  it('copes with a new change while an earlier refusal is still on screen', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    open({ waiting: 1, refused: [refusal] });
    expect(screen.getByRole('status')).toHaveTextContent('1 change waiting to be sent');
    expect(screen.getByText(refusal.message)).toBeInTheDocument();
  });

  it('stays put aside when the same clash is drawn again, and reopens for a newer one', async () => {
    const newer = { ...rack, updatedAt: '2030-01-01T00:00:00.000Z' };
    function Clash({ state }: { state: MyRackState }) {
      const [theirs, setTheirs] = useState(rack);
      const [, setDrawn] = useState(0);
      return (
        <>
          <button onClick={() => setDrawn((times) => times + 1)}>again</button>
          <button onClick={() => setTheirs(newer)}>newer</button>
          <SyncStatus state={{ ...state, waiting: 1, conflict: { mine: rack, theirs } }} />
        </>
      );
    }
    const { user } = show((state) => <Clash state={state} />);
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'again' }));
    expect(screen.queryByRole('button', { name: 'Keep this device’s' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'newer' }));
    expect(screen.getByRole('button', { name: 'Keep this device’s' })).toBeInTheDocument();
  });

  it('offers to discard a change the service keeps failing on, and calls nothing sent', async () => {
    const discard = vi.fn();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    function Stuck({ state }: { state: MyRackState }) {
      const [given, setGiven] = useState(false);
      const stuck = {
        change: refusal,
        discard: () => {
          discard();
          setGiven(true);
          return undefined;
        },
      };
      return <SyncStatus state={{ ...state, waiting: given ? 0 : 1, stuck: given ? null : stuck }} />;
    }
    const { user } = show((state) => <Stuck state={state} />);
    expect(screen.getByText('words I typed')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Discard this change' }));
    expect(discard).toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(/^That change is no longer waiting to be sent\.$/);
    expect(screen.getByRole('status')).toHaveFocus();
  });
});
