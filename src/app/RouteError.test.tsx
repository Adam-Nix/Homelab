import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRoutesStub, data } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { ApiError, OfflineError } from '~/api/errors';
import { reloadPage } from '~/offline/reload';
import { RouteError } from './RouteError';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn() }));
vi.mock('~/offline/reload', () => ({ reloadPage: vi.fn() }));

afterEach(() => vi.restoreAllMocks());

function show(thrown: () => unknown, copy?: Parameters<typeof RouteError>[0]['copy']) {
  const loader = vi.fn(() => {
    throw thrown();
  });
  const Stub = createRoutesStub([
    { path: '/thing', loader, Component: () => null, ErrorBoundary: () => <RouteError copy={copy} /> },
  ]);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Stub initialEntries={['/thing?a=1']} />
    </QueryClientProvider>,
  );
  return loader;
}

const failure =
  (status: number, kind = 'refused') =>
  () =>
    data({ kind, reference: 'ref12345' }, { status });
const title = (name: string) => screen.findByRole('heading', { level: 1, name });
const link = (name: string) => screen.queryByRole('link', { name });
const retry = () => link('Try again');

it.each([
  [404, 'There’s nothing at this address', false],
  [401, 'Sign in to see this page', false],
  [403, 'You don’t have access to this page', false],
  [429, 'Too many requests at once', true],
  [500, 'This page didn’t load', true],
  [502, 'This page didn’t load', true],
])('a %i says "%s"', async (status, heading, canRetry) => {
  show(failure(status));
  expect(await title(heading)).toBeInTheDocument();
  expect(document.title).toBe(`${heading} · Homelab`);
  expect(retry() !== null).toBe(canRetry);
  expect(link('Go to the home page')).toHaveAttribute('href', '/');
});

it('offers the way back after signing in', async () => {
  show(failure(401));
  await title('Sign in to see this page');
  expect(link('Sign in')).toHaveAttribute('href', '/sign-in?next=%2Fthing%3Fa%3D1');
});

it('offers somewhere to go from a missing page', async () => {
  show(failure(404));
  await title('There’s nothing at this address');
  expect(link('Explore homelabs')).toHaveAttribute('href', '/explore');
});

it('quotes a reference only when something broke on our side', async () => {
  show(failure(502, 'broken'));
  expect(await screen.findByText(/quote reference ref12345/)).toBeInTheDocument();
});

it('gives no reference for a missing page', async () => {
  show(failure(404));
  await title('There’s nothing at this address');
  expect(screen.queryByText(/ref12345/)).not.toBeInTheDocument();
});

it.each([
  ['a route failure', failure(503, 'offline')],
  ['the client’s own error', () => new OfflineError('no')],
])('says it is offline for %s', async (_, thrown) => {
  show(thrown);
  expect(await title('You’re offline')).toBeInTheDocument();
  expect(retry()).toBeInTheDocument();
});

it('reads an error from the service thrown while showing the page', async () => {
  show(() => new ApiError({ type: 't', title: 't', status: 403 }));
  expect(await title('You don’t have access to this page')).toBeInTheDocument();
});

it('uses the route’s own words when given them', async () => {
  show(failure(404), { missing: { title: 'No homelab', body: 'Gone.' } });
  expect(await title('No homelab')).toBeInTheDocument();
});

it('loads the page again when asked', async () => {
  const loader = show(failure(500));
  await title('This page didn’t load');
  await userEvent.click(screen.getByRole('link', { name: 'Try again' }));
  await waitFor(() => expect(loader).toHaveBeenCalledTimes(2));
});

it('gives way to the page as soon as it works, with reading starting at its heading', async () => {
  let works = false;
  const Stub = createRoutesStub([
    {
      path: '/thing',
      loader: () => {
        if (works) return null;
        throw failure(500)();
      },
      Component: () => <h1>The thing</h1>,
      ErrorBoundary: () => <RouteError />,
    },
  ]);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <main>
        <Stub initialEntries={['/thing']} />
      </main>
    </QueryClientProvider>,
  );
  await title('This page didn’t load');
  works = true;
  await userEvent.click(screen.getByRole('link', { name: 'Try again' }));
  await waitFor(async () => expect(await title('The thing')).toHaveFocus());
});

describe('when the app’s own code did not arrive', () => {
  beforeEach(() => {
    vi.mocked(browserApi).mockRejectedValue(new TypeError('Failed to fetch'));
    vi.mocked(reloadPage).mockClear();
  });
  afterEach(() => vi.mocked(browserApi).mockReset());

  it('starts the page afresh, because the browser may not ask for it again', async () => {
    show(failure(500));
    await title('This page didn’t load');
    await userEvent.click(screen.getByRole('link', { name: 'Try again' }));
    await waitFor(() => expect(reloadPage).toHaveBeenCalled());
  });

  it('stays put while there is no connection', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const loader = show(failure(503, 'offline'));
    await title('You’re offline');
    await userEvent.click(screen.getByRole('link', { name: 'Try again' }));
    await waitFor(() => expect(loader).toHaveBeenCalledTimes(2));
    expect(reloadPage).not.toHaveBeenCalled();
  });
});
