import { render, screen } from '@testing-library/react';
import { createRoutesStub } from 'react-router';
import ShareDialog from './ShareDialog';
import userEvent from '@testing-library/user-event';
import type { Rack } from '~/api/contract/racks';
import { useUnsentVisibility } from '../privacy-check/use-unsent-visibility';

vi.mock('../privacy-check/use-unsent-visibility', () => ({ useUnsentVisibility: vi.fn(() => null) }));

const rack = {
  owner: { handle: 'bo', displayName: 'Bo', sample: true },
  visibility: 'public',
  viewer: { isOwner: false },
} as Rack;

const show = (shown: Rack, onClose = () => undefined) => {
  const Stub = createRoutesStub([
    { path: '/', Component: () => <ShareDialog rack={shown} onClose={onClose} /> },
    { path: '/my-homelab', Component: () => null },
  ]);
  render(<Stub />);
};

describe('sharing a rack that a moderator has hidden', () => {
  it('offers no link, picture or badge, and says why', async () => {
    show({ ...rack, hidden: true });
    expect(await screen.findByText(/A moderator has hidden your homelab/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'source repository', hidden: true })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { hidden: true })).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { hidden: true })).not.toBeInTheDocument();
  });

  it('offers all of them otherwise', async () => {
    show(rack);
    expect(await screen.findAllByRole('textbox', { hidden: true })).toHaveLength(2);
    expect(screen.getByRole('img', { hidden: true })).toBeInTheDocument();
  });
});

it('says that a choice is needed when the change to who can see it clashes with another device', async () => {
  const unsent = { told: false, was: 'public', conflict: true, signInNeeded: false, kept: true } as const;
  vi.mocked(useUnsentVisibility).mockReturnValue(unsent);
  const onClose = vi.fn();
  show({ ...rack, viewer: { ...rack.viewer, isOwner: true } }, onClose);
  const choose = await screen.findByRole('link', { name: 'Choose which version to keep', hidden: true });
  expect(screen.queryByRole('textbox', { hidden: true })).not.toBeInTheDocument();
  await userEvent.setup().click(choose);
  // Opened over My rack, the link leads nowhere new, so the window has to close.
  expect(onClose).toHaveBeenCalled();
  vi.mocked(useUnsentVisibility).mockReturnValue(null);
});

it('keeps a name from adding links to the page a badge is pasted into', async () => {
  show({ ...rack, owner: { ...rack.owner, displayName: '](//evil.test)![x' } });
  const boxes = await screen.findAllByRole<HTMLInputElement>('textbox', { hidden: true });
  const badge = boxes[1]?.value ?? '';
  expect(badge).toContain(String.raw`\]\(//evil.test\)\!\[x`);
  // Left with one picture inside one link: the badge's own.
  expect(badge.replace(/\\./g, '').match(/\]\(/g)).toHaveLength(2);
});
