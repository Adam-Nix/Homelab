import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { browserApi } from '~/api/browser-client';

/** Puts an element on a page with a router and a query cache. The test mocks `~/api/browser-client`. */
export function renderScreen(element: ReactNode, { path = '/', client = new QueryClient() } = {}) {
  const router = createMemoryRouter([{ path: '*', element }], { initialEntries: [path] });
  const view = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { ...view, client, router };
}

/** Answers the named calls. Only what the screen under test makes is needed. */
export function answer(calls: Record<string, unknown>) {
  vi.mocked(browserApi).mockResolvedValue(calls as unknown as Awaited<ReturnType<typeof browserApi>>);
}
