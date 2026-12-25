import { render, screen } from '@testing-library/react';
import { createRoutesStub } from 'react-router';
import ShareDialog from './ShareDialog';
import type { Rack } from '~/api/contract/racks';

const rack = {
  owner: { handle: 'bo', displayName: 'Bo', sample: true },
  visibility: 'public',
  viewer: { isOwner: false },
} as Rack;

const show = (shown: Rack) => {
  const Stub = createRoutesStub([
    { path: '/', Component: () => <ShareDialog rack={shown} onClose={() => undefined} /> },
  ]);
  render(<Stub />);
};

describe('sharing a rack that a moderator has hidden', () => {
  it('offers no link, picture or badge, and says why', async () => {
    show({ ...rack, hidden: true });
    expect(await screen.findByText(/A moderator has hidden your rack/)).toBeInTheDocument();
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

it('keeps a name from adding links to the page a badge is pasted into', async () => {
  show({ ...rack, owner: { ...rack.owner, displayName: '](//evil.test)![x' } });
  const boxes = await screen.findAllByRole<HTMLInputElement>('textbox', { hidden: true });
  const badge = boxes[1]?.value ?? '';
  expect(badge).toContain(String.raw`\]\(//evil.test\)\!\[x`);
  // Left with one picture inside one link: the badge's own.
  expect(badge.replace(/\\./g, '').match(/\]\(/g)).toHaveLength(2);
});
