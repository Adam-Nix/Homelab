import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { browserApi } from '~/api/browser-client';
import type { Report } from '~/api/contract/account';
import { ApiError } from '~/api/errors';
import { keys } from '~/api/queries';
import { useToasts } from '~/components/Toasts';
import type { Action } from './ReportCard';
import { messages } from './messages';

interface Decision {
  report: Report;
  action: Action;
  /** Where its card was, for moving focus afterwards. */
  index: number;
}

export function useDecide(onDecided: (report: Report, index: number) => void) {
  const client = useQueryClient();
  const { say } = useToasts();
  /** Kept apart from the cache, which only ever holds what the service sent. */
  const [decided, setDecided] = useState<ReadonlySet<string>>(new Set());
  const [pending, setPending] = useState<ReadonlyMap<string, Action>>(new Map());
  // Read at click time, before the state above has caught up.
  const inFlight = useRef(new Set<string>());

  const mutation = useMutation({
    mutationFn: async ({ report, action }: Decision) =>
      (await browserApi()).decideReport({ params: { id: report.id }, body: { action } }),
    onSuccess: async (_, { report, action, index }) => {
      onDecided(report, index);
      setDecided((old) => new Set(old).add(report.id));
      say(messages.done[action](report.about.displayName));
      // Fetched again so the cursor counts from the queue as it is now, and nothing is skipped.
      // The rest is what people can see of that rack, which has just changed.
      await client.invalidateQueries({
        predicate: ({ queryKey: [kind] }) =>
          kind === keys.reports[0] || kind === 'rack' || kind === 'explore',
      });
    },
    onError: async (error, { report, index }) => {
      const taken = error instanceof ApiError && error.status === 409;
      say(taken ? messages.alreadyDecided : messages.failed);
      if (!taken) return;
      onDecided(report, index);
      setDecided((old) => new Set(old).add(report.id));
      await client.invalidateQueries({ queryKey: keys.reports });
    },
    onSettled: (_data, _error, { report }) => {
      inFlight.current.delete(report.id);
      setPending((old) => new Map([...old].filter(([id]) => id !== report.id)));
    },
  });

  return {
    decided,
    pending,
    decide: (report: Report, action: Action, index: number) => {
      if (inFlight.current.has(report.id)) return;
      inFlight.current.add(report.id);
      setPending((old) => new Map(old).set(report.id, action));
      mutation.mutate({ report, action, index });
    },
  };
}
