import { useMutation, useQueryClient } from '@tanstack/react-query';
import { browserApi } from '~/api/browser-client';
import type { Want } from '~/api/contract/account';
import type { ApiResult } from '~/api/client';
import type { MyRack } from '~/api/contract/racks';
import { keys } from '~/api/queries';
import { useToasts } from '~/components/Toasts';
import { messages } from './messages';

/** What happened after "Installed it", as the page says it. */
export interface Installed {
  text: string;
}

/** Racks, comparisons, app pages and the roundup all depend on what you run. */
const showsYourApps = new Set(['rack', 'explore', 'compare', 'app']);

function describe(want: Want, rack: MyRack): Installed {
  const [top] = rack.items;
  // Already in the rack: the service only takes it off the list, and credits nobody.
  if (top?.app.id !== want.app.id) return { text: messages.page.alreadyThere(want.app.name) };
  return { text: messages.page.installed(want.app.name, top.creditedTo?.displayName ?? null) };
}

/** The two things to do with a saved app: put it in the rack, or take it off the list. */
export function useWantList(onGone: (want: Want, installed: Installed | null) => void) {
  const client = useQueryClient();
  const { say } = useToasts();

  const forget = (id: string) =>
    client.setQueryData<ApiResult<{ items: Want[] }>>(
      keys.wants,
      (old) => old && { ...old, data: { items: old.data.items.filter((one) => one.id !== id) } },
    );

  const refreshOthers = () =>
    client.invalidateQueries({
      predicate: ({ queryKey: [kind, part] }) =>
        showsYourApps.has(String(kind)) || (kind === 'me' && part === 'roundup'),
    });

  const restore = useMutation({
    mutationFn: async (want: Want) =>
      (await browserApi()).addWant({ body: { appId: want.app.id, from: want.from?.handle } }),
    onSuccess: async (result) => {
      client.setQueryData(keys.wants, result);
      await refreshOthers();
    },
    onError: (_, want) => say(messages.notSaved(want.app.name)),
  });

  const remove = useMutation({
    mutationFn: async (want: Want) => (await browserApi()).removeWant({ params: { id: want.id } }),
    onSuccess: async (result, want) => {
      client.setQueryData(keys.wants, result);
      onGone(want, null);
      say(messages.removed(want.app.name), { undo: () => restore.mutate(want) });
      await refreshOthers();
    },
    onError: (_, want) => say(messages.notRemoved(want.app.name)),
  });

  const install = useMutation({
    mutationFn: async (want: Want) => (await browserApi()).installWant({ params: { id: want.id } }),
    onSuccess: async (result, want) => {
      client.setQueryData(keys.myRack, result);
      forget(want.id);
      onGone(want, describe(want, result.data));
      await refreshOthers();
    },
    onError: (_, want) => say(messages.page.notInstalled(want.app.name)),
  });

  return {
    installing: install.isPending ? install.variables.id : null,
    removing: remove.isPending ? remove.variables.id : null,
    install: (want: Want) => install.mutate(want),
    remove: (want: Want) => remove.mutate(want),
  };
}
