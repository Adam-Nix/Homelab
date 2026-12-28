import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { AppPage, AppRef } from '~/api/contract/catalogue';
import { Figures } from './Figures';
import { barBlocks, blockSize, blocksFor } from './UnitBars';

const app = (name: string): AppRef => ({
  id: name,
  slug: name.toLowerCase(),
  name,
  summary: '',
  category: 'media',
  cable: 'blue',
  caution: null,
});

const withheld = { status: 'not-enough-data', minimum: 20 } as const;

const page: AppPage = {
  app: { ...app('Jellyfin'), slug: 'jellyfin', images: [] },
  description: '',
  officialUrl: 'https://jellyfin.org',
  racks: withheld,
  oftenWith: withheld,
  movedFrom: withheld,
  movedTo: withheld,
  stopReasons: withheld,
  keepNotes: [],
  stopNotes: [],
  similar: [],
  viewer: { isFollowing: false, isWanted: false, isInRack: false },
};

const show = (value: AppPage) =>
  render(
    <MemoryRouter>
      <Figures page={value} />
    </MemoryRouter>,
  );

describe('figures', () => {
  it('says once that there is not enough data', () => {
    show(page);
    expect(screen.getAllByText(/enough data/i)).toHaveLength(1);
    expect(screen.getByText(/at least 20 homelabs/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
  });

  it('writes every number beside its bar, and names what is withheld', () => {
    show({
      ...page,
      racks: { status: 'ok', value: 36, basis: 36 },
      oftenWith: { status: 'ok', basis: 36, items: [{ app: app('Immich'), racks: 24 }] },
      movedFrom: { status: 'ok', basis: 21, items: [{ app: app('Plex'), racks: 1 }] },
    });
    expect(screen.getByText('public homelabs run this.')).toBeInTheDocument();
    expect(screen.getByText('24 of 36 homelabs')).toBeInTheDocument();
    expect(screen.getByText('Each block is 2 homelabs.')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Moved here from' })).toHaveTextContent('Plex1 homelab');
    expect(screen.getByText(/what people moved to and why people stop/)).toBeInTheDocument();
  });

  it('keeps blocks honest at both ends', () => {
    expect(blockSize(12)).toBe(1);
    expect(blockSize(41)).toBe(3);
    expect(blocksFor(1, 5)).toBe(1);
    expect(blocksFor(0, 5)).toBe(0);
  });
});

describe('figure details', () => {
  it('never draws a full bar for less than every rack', () => {
    // 39 of 40 rounds up to every block.
    expect(barBlocks(39, 40)).toMatchObject({ filled: 19, total: 20 });
    expect(barBlocks(40, 40)).toMatchObject({ filled: 20, total: 20 });
  });

  it('puts the two sides of the moves under the moves heading', () => {
    const moves = { status: 'ok', basis: 2, items: [{ app: app('Plex'), racks: 2 }] } as const;
    show({
      ...page,
      movedFrom: { ...moves, items: [...moves.items] },
      movedTo: { ...moves, items: [...moves.items] },
    });
    const names = screen.getAllByRole('heading', { level: 4 }).map((one) => one.textContent);
    expect(names).toEqual(['Moved here from', 'Moved on to']);
  });
});
