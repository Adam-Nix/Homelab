import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { MyRack } from '~/api/contract/racks';
import { ConflictDialog } from './ConflictDialog';
import { item, rack } from './test-rack';

const version = (visibility: MyRack['visibility']) =>
  // The dialog reads only these five parts of a rack.
  ({ items: [], stopped: [], hardware: [], finish: 'charcoal', visibility }) as unknown as MyRack;

describe('ConflictDialog', () => {
  it('tells apart versions that differ only in why something stopped or in a machine’s size', async () => {
    const app = { id: 'a', slug: 'a', name: 'Alpha', category: 'media' };
    const with_ = (note: string, memoryGb: number) =>
      ({
        ...version('public'),
        stopped: [{ id: 's', app, reason: 'too-heavy', note, movedTo: null }],
        hardware: [{ id: 'h', kind: 'mini-pc', system: 'debian', memoryGb, storageTb: 2 }],
      }) as unknown as MyRack;
    render(
      <ConflictDialog
        conflict={{ mine: with_('Ate memory', 16), theirs: with_('Too slow', 32) }}
        onResolve={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(await screen.findByText('Ate memory')).toBeInTheDocument();
    expect(screen.getByText('Too slow')).toBeInTheDocument();
    // What differs names the machines as well, so each is looked for in its own version.
    const version_ = (name: string) => screen.getByRole('heading', { name }).closest('section');
    expect(version_('This device')).toHaveTextContent(/16 GB memory, 2 TB storage/);
    expect(version_('Your account')).toHaveTextContent(/32 GB memory/);
  });

  it('says when the question has changed, and shows the way in when the session has ended', () => {
    const both = { mine: version('private'), theirs: version('public') };
    const shown = (id: string, signIn: string | null) => (
      <MemoryRouter>
        <ConflictDialog conflict={{ ...both, id }} onResolve={vi.fn()} onClose={vi.fn()} signIn={signIn} />
      </MemoryRouter>
    );
    const { rerender } = render(shown('one', null));
    expect(screen.queryByText(/This changed while the question was open/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
    rerender(shown('two', '/sign-in'));
    expect(screen.getByText(/This changed while the question was open/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in');
  });

  it('shows both versions and sends the choice', async () => {
    const onResolve = vi.fn().mockResolvedValue(undefined);
    render(
      <ConflictDialog
        conflict={{ mine: version('private'), theirs: version('public') }}
        onResolve={onResolve}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('heading', { name: 'This device' })).toBeInTheDocument();
    expect(screen.getByText('Private')).toBeInTheDocument();
    expect(screen.getByText('Public')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Keep my account’s' }));
    expect(onResolve).toHaveBeenCalledWith('theirs', undefined);
  });

  it('lists what differs under its own heading, ahead of both versions', async () => {
    const names = Array.from({ length: 40 }, (_, at) => `App ${at + 1}`);
    const mine = { ...rack, items: names.map(item) };
    const theirs = {
      ...mine,
      visibility: 'private' as const,
      items: mine.items.map((one) =>
        one.app.name === 'App 30' ? { ...one, note: 'Moved to the NAS' } : one,
      ),
    };
    render(<ConflictDialog conflict={{ mine, theirs }} onResolve={vi.fn()} onClose={vi.fn()} />);
    const list = await screen.findByRole('region', { name: 'What differs' }, { timeout: 5000 });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((line) => line.textContent),
    ).toEqual(['Note differs: App 30', 'Who can see it: Public on this device, Private on your account']);
    const version = screen.getByRole('heading', { name: 'This device' });
    expect(list.compareDocumentPosition(version) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('Moved to the NAS')).toBeInTheDocument();
  });

  it('says so when only the order differs', async () => {
    const theirs = { ...rack, items: [...rack.items.slice(1), ...rack.items.slice(0, 1)] };
    render(<ConflictDialog conflict={{ mine: rack, theirs }} onResolve={vi.fn()} onClose={vi.fn()} />);
    const list = await screen.findByRole('region', { name: 'What differs' }, { timeout: 5000 });
    expect(within(list).getByRole('listitem')).toHaveTextContent(/^The order differs\. Moved: Alpha$/);
  });
});
