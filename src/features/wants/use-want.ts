import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import { browserApi } from '~/api/browser-client';
import type { AppRef } from '~/api/contract/catalogue';
import { keys } from '~/api/queries';
import { signInPath, useSession } from '~/app/session';
import { useToasts } from '~/components/Toasts';
import { messages } from './messages';

/** Saves an app to the list, with where the idea came from, and offers to undo it. */
export function useWant(app: AppRef, from?: string) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const { person } = useSession();
  const { say } = useToasts();

  const refresh = () =>
    // Racks and app pages also show whether an app is on your list.
    client.invalidateQueries({
      predicate: ({ queryKey: [kind] }) => kind === 'rack' || kind === 'app' || kind === 'compare',
    });

  const remove = useMutation({
    mutationFn: async (id: string) => (await browserApi()).removeWant({ params: { id } }),
    onSuccess: async (result) => {
      client.setQueryData(keys.wants, result);
      say(messages.removed(app.name));
      await refresh();
    },
    onError: () => say(messages.notRemoved(app.name)),
  });

  const add = useMutation({
    mutationFn: async () => (await browserApi()).addWant({ body: { appId: app.id, from } }),
    onSuccess: async (result) => {
      client.setQueryData(keys.wants, result);
      const saved = result.data.items.find((want) => want.app.id === app.id);
      say(messages.saved(app.name), saved && { undo: () => remove.mutate(saved.id) });
      await refresh();
    },
    onError: () => say(messages.notSaved(app.name)),
  });

  return {
    busy: add.isPending || remove.isPending,
    save: () => {
      if (person) add.mutate();
      else void navigate(signInPath(location.pathname + location.search));
    },
  };
}
