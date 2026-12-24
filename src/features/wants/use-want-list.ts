import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { browserApi } from '~/api/browser-client';
import type { Want } from '~/api/contract/account';
import type { AppRef } from '~/api/contract/catalogue';
import type { ApiResult } from '~/api/client';
import { ApiError } from '~/api/errors';
import type { MyRack } from '~/api/contract/racks';
import { keys } from '~/api/queries';
import { useToasts } from '~/components/Toasts';
import { isSignedOut, whyNot } from '~/features/auth/SignedOutHint';
import { rackChangedElsewhere } from '~/offline/rack-changed';
import { messages } from './messages';

/** What happened after "Installed it", as the page says it. */
export interface Installed {
  text: string;
  /** The app that has just joined the rack, so that a word can be said about listing it. */
  added?: AppRef;
}

/** Racks, comparisons, app pages and the roundup all depend on what you run. */
const showsYourApps = new Set(['rack', 'explore', 'compare', 'app']);

function describe(want: Want, rack: MyRack): Installed {
  const [top] = rack.items;
  // Already in the rack: the service only takes it off the list, and credits nobody.
  if (top?.app.id !== want.app.id) return { text: messages.page.alreadyThere(want.app.name) };
  return {
    text: messages.page.installed(want.app.name, top.creditedTo?.displayName ?? null),
    added: want.app,
  };
}

/** Which saved apps have a request on the way. A second press on one is ignored. */
function useInFlight() {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  // Read at click time, before the state above has caught up.
  const current = useRef(new Set<string>());
  const publish = () => setIds(new Set(current.current));
  return {
    ids,
    start: (id: string) => {
      if (current.current.has(id)) return false;
      current.current.add(id);
      publish();
      return true;
    },
    has: (id: string) => current.current.has(id),
    end: (id: string) => {
      current.current.delete(id);
      publish();
    },
  };
}

interface Outcomes {
  onGone: (want: Want, installed: Installed | null) => void;
  /** An undone removal. */
  onRestored: (want: Want) => void;
}

/** The two things to do with a saved app: put it in the rack, or take it off the list. */
export function useWantList({ onGone, onRestored }: Outcomes) {
  const installing = useInFlight();
  const removing = useInFlight();
  const client = useQueryClient();
  const { say } = useToasts();

  const forget = (id: string) =>
    client.setQueryData<ApiResult<{ items: Want[] }>>(
      keys.wants,
      (old) => old && { ...old, data: { items: old.data.items.filter((one) => one.id !== id) } },
    );

  /** Taken off elsewhere, in another tab say: the list here is out of date. */
  const alreadyGone = (error: unknown, want: Want) => {
    if (!(error instanceof ApiError && error.status === 404)) return false;
    forget(want.id);
    onGone(want, null);
    say(messages.alreadyRemoved(want.app.name));
    void client.invalidateQueries({ queryKey: keys.wants });
    return true;
  };

  const refreshOthers = () =>
    client.invalidateQueries({
      predicate: ({ queryKey: [kind, part] }) =>
        showsYourApps.has(String(kind)) || (kind === 'me' && part === 'roundup'),
    });

  const restore = useMutation({
    mutationFn: async (want: Want) =>
      (await browserApi()).addWant({ body: { appId: want.app.id, from: want.from?.handle } }),
    onSuccess: async (result, want) => {
      // Only this one here as well. It was saved just now, so it goes first.
      const back = result.data.items.find((one) => one.app.id === want.app.id);
      if (back) {
        forget(back.id);
        client.setQueryData<ApiResult<{ items: Want[] }>>(
          keys.wants,
          (old) => old && { ...old, data: { items: [back, ...old.data.items] } },
        );
      }
      onRestored(want);
      say(messages.page.restored(want.app.name));
      await refreshOthers();
    },
    onError: (error, want) => {
      if (!isSignedOut(error)) say(whyNot(error, messages.notSaved(want.app.name)));
    },
  });

  const remove = useMutation({
    mutationFn: async (want: Want) => (await browserApi()).removeWant({ params: { id: want.id } }),
    onSuccess: async (_, want) => {
      // Only this one: replies can arrive out of order, and an older list would bring others back.
      forget(want.id);
      onGone(want, null);
      say(messages.removed(want.app.name), { undo: () => restore.mutate(want) });
      await refreshOthers();
    },
    onError: (error, want) => {
      if (!isSignedOut(error) && !alreadyGone(error, want))
        say(whyNot(error, messages.notRemoved(want.app.name)));
    },
    onSettled: (_data, _error, want) => removing.end(want.id),
  });

  const install = useMutation({
    mutationFn: async (want: Want) => (await browserApi()).installWant({ params: { id: want.id } }),
    onSuccess: async (result, want) => {
      rackChangedElsewhere(client, result);
      forget(want.id);
      onGone(want, describe(want, result.data));
      await refreshOthers();
    },
    onError: (error, want) => {
      if (!isSignedOut(error) && !alreadyGone(error, want))
        say(whyNot(error, messages.page.notInstalled(want.app.name)));
    },
    onSettled: (_data, _error, want) => installing.end(want.id),
  });

  return {
    error: install.error ?? remove.error ?? restore.error,
    installing: installing.ids,
    removing: removing.ids,
    install: (want: Want) => {
      // One thing at a time for each app: both at once would report contradicting outcomes.
      if (!removing.has(want.id) && installing.start(want.id)) install.mutate(want);
    },
    remove: (want: Want) => {
      if (!installing.has(want.id) && removing.start(want.id)) remove.mutate(want);
    },
  };
}
