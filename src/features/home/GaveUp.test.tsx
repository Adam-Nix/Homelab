import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { createRoutesStub } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppPage } from '~/api/contract/catalogue';
import { createQueryClient } from '~/app/query-client';
import { GaveUp } from './GaveUp';

const service = vi.hoisted((): { api: unknown } => ({ api: null }));
vi.mock('~/api/browser-client', () => ({ browserApi: () => Promise.resolve(service.api) }));

/** Only what the section reads. */
const page = (slug: string, withFigure: boolean) => ({
  app: { id: slug, slug, name: slug },
  stopReasons: withFigure
    ? { status: 'ok', basis: 30, items: [{ reason: 'too-heavy', people: 12 }] }
    : { status: 'not-enough-data', minimum: 20 },
  stopNotes: [{ handle: 'bo', displayName: 'Bo', note: 'Too much.', reason: null }],
});

function open(withFigures: string[]) {
  service.api = {
    getApp: ({ params: { slug } }: { params: { slug: string } }) =>
      Promise.resolve({ data: page(slug, withFigures.includes(slug)) as unknown as AppPage }),
  };
  const Stub = createRoutesStub([{ path: '/', Component: GaveUp }]);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <Stub />
    </QueryClientProvider>,
  );
}

describe('what people gave up on', () => {
  beforeEach(() => {
    service.api = null;
  });

  it.each([
    [['nextcloud', 'plex', 'watchtower'], 'Counted from public homelabs.'],
    [[], /^A figure needs 20 people who stopped/],
    [['plex'], /^Figures are counted from public homelabs\. Where fewer than 20 people/],
  ])('introduces figures for %o', async (withFigures, words) => {
    open(withFigures);
    expect(await screen.findByText(words)).toBeInTheDocument();
  });
});
