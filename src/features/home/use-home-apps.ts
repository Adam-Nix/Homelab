import { useQueries } from '@tanstack/react-query';
import { browserApi } from '~/api/browser-client';
import type { CatalogueApp } from '~/api/contract/catalogue';
import { commonSlugs, homeQueries, starterSlugs } from './queries';

/** The few catalogue apps the page offers, gathered from their searches. */
export function useHomeApps() {
  const results = useQueries({ queries: homeQueries.apps(browserApi) });
  const found = results.flatMap((result) => result.data?.data.items ?? []);
  const pick = (slugs: string[]): CatalogueApp[] =>
    slugs.flatMap((slug) => found.find((app) => app.slug === slug) ?? []);
  const pending = results.some((result) => result.isPending);
  const error = results.find((result) => result.error)?.error ?? null;
  return {
    // All or nothing: half a starter would be stored as what the visitor chose.
    starter: pending || error ? [] : pick(starterSlugs),
    common: pick(commonSlugs),
    pending,
    error,
    busy: results.some((result) => result.isFetching),
    retry: () => results.forEach((result) => result.error && void result.refetch()),
  };
}
