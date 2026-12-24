import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';

type Drafts = Partial<Record<string, string>>;

/**
 * Notes typed and not yet saved, by app. They are held in memory in the query
 * cache under `me`, so that signing out empties them along with everything else.
 */
export function useDrafts(handle: string) {
  const client = useQueryClient();
  const queryKey = ['me', 'drafts', handle];
  const { data } = useQuery<Drafts>({ queryKey, queryFn: skipToken, gcTime: Infinity, staleTime: Infinity });
  const change = (app: string, next: (before: string | undefined) => string | undefined) =>
    client.setQueryData<Drafts>(queryKey, (all) => ({ ...all, [app]: next(all?.[app]) }));

  return {
    of: (app: string) => data?.[app],
    type: (app: string, note: string) => change(app, () => note),
    /** Forgets a draft that has been saved, unless more was typed while it was on its way. */
    saved: (app: string, sent: string) => change(app, (now) => (now === sent ? undefined : now)),
  };
}
