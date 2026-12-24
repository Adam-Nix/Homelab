import { QueryClient } from '@tanstack/react-query';
import { shouldRetry } from '~/api/queries';

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: shouldRetry,
        // The service worker answers from saved copies, so a query is worth trying offline.
        networkMode: 'always',
        refetchOnWindowFocus: false,
      },
      mutations: { networkMode: 'always' },
    },
  });
}

let shared: QueryClient | undefined;

/** One cache for the life of the page. Never call this on the server, where people share a process. */
export function browserQueryClient() {
  if (typeof document === 'undefined') throw new Error('The shared query cache is for the browser only.');
  shared ??= createQueryClient();
  return shared;
}
