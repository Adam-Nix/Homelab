import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { MyRack } from '~/api/contract/racks';
import { ConflictDialog } from './ConflictDialog';

const version = (visibility: MyRack['visibility']) =>
  // The dialog reads only these four parts of a rack.
  ({ items: [], hardware: [], finish: 'charcoal', visibility }) as unknown as MyRack;

describe('ConflictDialog', () => {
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
