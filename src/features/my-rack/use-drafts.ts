import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';

type Drafts = Partial<Record<string, string>>;

/**
 * Notes typed and not yet saved, by app. A copy is held in memory in the query
 * cache under `me`, so that signing out empties it along with everything else.
 * The cache tells React a moment late, so a text field must never take its value
 * from here: read it once with `of`, then keep the text in state.
 */
export function useDrafts(handle: string) {
  const client = useQueryClient();
  const queryKey = ['me', 'drafts', handle];
  // Watched only so that the cache holds on to the drafts while the page is up.
  useQuery<Drafts>({ queryKey, queryFn: skipToken, gcTime: Infinity, staleTime: Infinity });
  const change = (app: string, next: (before: string | undefined) => string | undefined) =>
    client.setQueryData<Drafts>(queryKey, (all) => ({ ...all, [app]: next(all?.[app]) }));

  return {
    of: (app: string) => client.getQueryData<Drafts>(queryKey)?.[app],
    type: (app: string, note: string) => change(app, () => note),
    /** Forgets a draft that has been saved, unless more was typed while it was on its way. */
    saved: (app: string, sent: string) => change(app, (now) => (now === sent ? undefined : now)),
  };
}
