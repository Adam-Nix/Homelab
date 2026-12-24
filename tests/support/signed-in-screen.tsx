/** For tests of signed-in screens: the providers they need around them. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { type ReactNode, Suspense } from 'react';
import { MemoryRouter } from 'react-router';
import type { ApiResult } from '~/api/client';
import type { PersonRef } from '~/api/contract/racks';
import { ToastProvider } from '~/components/Toasts';

export const answer = <T,>(data: T): ApiResult<T> => ({ data, etag: '"1"', savedAt: null });

export const someone = (name: string): PersonRef => ({
  handle: name.toLowerCase(),
  displayName: name,
  sample: true,
});

export function renderScreen(screen: ReactNode, client = new QueryClient()) {
  client.setDefaultOptions({ queries: { retry: false, staleTime: 30_000 } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ToastProvider>
          <Suspense>{screen}</Suspense>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

export const appRef = (name: string) => ({
  id: `app_${name.toLowerCase()}`,
  slug: name.toLowerCase(),
  name,
  summary: 'Does a thing',
  category: 'other' as const,
  cable: 'blue' as const,
  caution: null,
});
