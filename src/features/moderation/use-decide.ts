import { type InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { browserApi } from '~/api/browser-client';
import type { ApiResult } from '~/api/client';
import type { Report } from '~/api/contract/account';
import { ApiError } from '~/api/errors';
import { keys } from '~/api/queries';
import { useToasts } from '~/components/Toasts';
import type { Action } from './ReportCard';
import { messages } from './messages';

type Pages = InfiniteData<ApiResult<{ items: Report[]; nextCursor: string | null }>>;

interface Decision {
  report: Report;
  action: Action;
}

export function useDecide(onDecided: (report: Report) => void) {
  const client = useQueryClient();
  const { say } = useToasts();

  const mutation = useMutation({
    mutationFn: async ({ report, action }: Decision) =>
      (await browserApi()).decideReport({ params: { id: report.id }, body: { action } }),
    onSuccess: async ({ data }, { report, action }) => {
      onDecided(report);
      client.setQueryData<Pages>(
        keys.reports,
        (old) =>
          old && {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              data: { ...page.data, items: page.data.items.map((one) => (one.id === data.id ? data : one)) },
            })),
          },
      );
      say(messages.done[action](report.about.displayName));
      // What people can see of that rack has just changed.
      await client.invalidateQueries({
        predicate: ({ queryKey: [kind] }) => kind === 'rack' || kind === 'explore',
      });
    },
    onError: async (error) => {
      const taken = error instanceof ApiError && error.status === 409;
      say(taken ? messages.alreadyDecided : messages.failed);
      if (taken) await client.invalidateQueries({ queryKey: keys.reports });
    },
  });

  return {
    pending: mutation.isPending ? mutation.variables : null,
    decide: (report: Report, action: Action) => mutation.mutate({ report, action }),
  };
}
