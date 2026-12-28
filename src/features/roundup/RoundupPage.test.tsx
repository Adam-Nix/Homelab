import { screen } from '@testing-library/react';
import type { Roundup } from '~/api/contract/account';
import { answer, appRef, renderScreen, someone } from '../../../tests/support/signed-in-screen';
import { RoundupPage } from './RoundupPage';

const api = vi.hoisted(() => ({
  getRoundup: vi.fn(),
  getFollowing: vi.fn(),
  getMyRack: vi.fn(),
  getHiddenPeople: vi.fn(),
}));
vi.mock('~/api/browser-client', () => ({ browserApi: () => Promise.resolve(api) }));

const week = { weekStart: '2026-12-17T00:00:00.000Z', weekEnd: '2026-12-24T00:00:00.000Z' };
const withheld = { status: 'not-enough-data' as const, minimum: 20 };

const plenty: Roundup = {
  ...week,
  similarSetups: { status: 'ok', value: 31, basis: 31 },
  added: { status: 'ok', basis: 31, items: [{ app: appRef('Dawarich'), racks: 6 }] },
  leaving: { status: 'ok', basis: 31, items: [] },
  followedApps: [{ app: appRef('Immich'), addedBy: { status: 'ok', value: 1, basis: 23 } }],
  people: [
    {
      person: someone('Mara'),
      changes: [{ id: 'c1', kind: 'added', app: appRef('Komga'), at: week.weekStart }],
    },
  ],
};
const little: Roundup = {
  ...week,
  similarSetups: withheld,
  added: withheld,
  leaving: withheld,
  followedApps: [{ app: appRef('Frigate'), addedBy: withheld }],
  people: [],
};

function open(roundup: Roundup, followed: string[], mine: string[] = [], muted: string[] = []) {
  api.getHiddenPeople.mockResolvedValue(answer({ blocked: [], muted: muted.map(someone) }));
  api.getRoundup.mockResolvedValue(answer(roundup));
  api.getFollowing.mockResolvedValue(answer({ people: followed.map(someone), apps: [] }));
  api.getMyRack.mockResolvedValue(answer({ items: mine.map((name) => ({ app: appRef(name) })) }));
  renderScreen(<RoundupPage />);
}

describe('weekly roundup', () => {
  it('gives each figure with its basis and ends the week', async () => {
    open(plenty, ['Mara', 'Tomek'], ['Dawarich']);
    expect(await screen.findByText(/6 of 31 setups like yours added/)).toHaveTextContent(
      '6 of 31 setups like yours added Dawarich. You run this',
    );
    expect(screen.getByText('Nobody in those setups stopped using an app this week.')).toBeVisible();
    expect(screen.getByText(/1 homelab added it this week. 23 homelabs run it./)).toBeVisible();
    expect(screen.getByText('Nothing new from Tomek.')).toBeVisible();
    expect(screen.getByText(/That’s all for this week/)).toHaveTextContent('31 December 2026');
    expect(screen.queryByText(/only show a figure/)).toBeNull();
  });

  it('states the minimum once when there is not enough data, and stays useful', async () => {
    open(little, []);
    expect(await screen.findByText(/at least 20 homelabs/)).toBeVisible();
    expect(screen.getAllByText(/\b20\b/)).toHaveLength(1);
    expect(screen.getByText(/Your homelab is empty/)).toBeVisible();
    expect(screen.getByText('Too few homelabs run Frigate.')).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'What they added' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Find someone to follow' })).toHaveAttribute('href', '/explore');
  });

  it('says “other homelabs” for an app the reader runs, who is not one of those counted', async () => {
    open(plenty, [], ['Immich']);
    expect(
      await screen.findByText(/1 other homelab added it this week. 23 other homelabs run it./),
    ).toBeVisible();
  });

  it('says “other homelabs” where too few of them run an app of the reader’s', async () => {
    open(little, [], ['Frigate']);
    expect(await screen.findByText('Too few other homelabs run Frigate.')).toBeVisible();
  });

  it('leaves muted people out of those with nothing new', async () => {
    open(plenty, ['Mara', 'Tomek', 'Priya'], [], ['Priya']);
    expect(await screen.findByText('Nothing new from Tomek.')).toBeVisible();
    expect(screen.queryByText(/Priya/)).toBeNull();
  });
});
