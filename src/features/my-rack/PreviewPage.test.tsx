import { render, screen } from '@testing-library/react';
import { createRoutesStub } from 'react-router';
import type { MyRackState } from '~/offline/rack-edit';
import { useUnsentVisibility } from '../privacy-check/use-unsent-visibility';
import { PreviewPage } from './PreviewPage';

vi.mock('../privacy-check/use-unsent-visibility', () => ({ useUnsentVisibility: vi.fn() }));
vi.mock('~/app/site', () => ({ useSite: () => ({ renderedAt: '2026-01-01T00:00:00Z', origin: '' }) }));

const rack = {
  owner: { handle: 'jo', displayName: 'Jo', bio: '' },
  visibility: 'private',
  finish: 'charcoal',
  hardware: [],
  items: [],
  stopped: [],
  changes: [],
};

it.each([
  [true, 'Choose which version to keep', /has not been sent yet/],
  [false, /has not been sent yet/, 'Choose which version to keep'],
])('with a clash %s, says what the change waits for', async (conflict, said, unsaid) => {
  const unsent = { told: true, was: 'public', conflict, signInNeeded: false, kept: true } as const;
  vi.mocked(useUnsentVisibility).mockReturnValue(unsent);
  const Stub = createRoutesStub([
    { path: '/', Component: () => <PreviewPage state={{ rack } as unknown as MyRackState} /> },
  ]);
  render(<Stub />);
  expect(await screen.findByText(said)).toBeVisible();
  expect(screen.queryByText(unsaid)).not.toBeInTheDocument();
});
