import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { MyRack } from '~/api/contract/racks';
import { ConflictDialog } from './ConflictDialog';

const version = (visibility: MyRack['visibility']) =>
  // The dialog reads only these five parts of a rack.
  ({ items: [], stopped: [], hardware: [], finish: 'charcoal', visibility }) as unknown as MyRack;

describe('ConflictDialog', () => {
  it('tells apart versions that differ only in why something stopped or in a machine’s size', () => {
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
    expect(screen.getByText('Ate memory')).toBeInTheDocument();
    expect(screen.getByText('Too slow')).toBeInTheDocument();
    expect(screen.getByText(/16 GB memory, 2 TB storage/)).toBeInTheDocument();
    expect(screen.getByText(/32 GB memory/)).toBeInTheDocument();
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
    await userEvent.click(screen.getByRole('button', { name: 'Keep the other one' }));
    expect(onResolve).toHaveBeenCalledWith('theirs');
  });
});
