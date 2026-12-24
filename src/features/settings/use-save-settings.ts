import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { browserApi } from '~/api/browser-client';
import type { ApiResult } from '~/api/client';
import type { EditSettings, Settings } from '~/api/contract/account';
import { keys } from '~/api/queries';

const mutationKey = ['save-settings'];

/** The settings as they will be once `body` is saved. */
function merge(settings: Settings, { displayName, bio, notifications }: EditSettings): Settings {
  return {
    ...settings,
    ...(displayName === undefined ? {} : { displayName }),
    ...(bio === undefined ? {} : { bio }),
    notifications: { ...settings.notifications, ...notifications },
  };
}

/** What puts back only what `body` changed, leaving later changes alone. */
function reverse(before: Settings, { displayName, bio, notifications }: EditSettings): EditSettings {
  return {
    ...(displayName === undefined ? {} : { displayName: before.displayName }),
    ...(bio === undefined ? {} : { bio: before.bio }),
    notifications: Object.fromEntries(
      Object.keys(notifications ?? {}).map((key) => [
        key,
        before.notifications[key as keyof Settings['notifications']],
      ]),
    ),
  };
}

/** Saves go one after another and show at once. */
export function useSaveSettings() {
  const client = useQueryClient();
  // The mutation only reports its latest call, and an earlier one can be the one that fails.
  const [failure, setFailure] = useState<Error | null>(null);
  const change = (body: EditSettings) =>
    client.setQueryData<ApiResult<Settings>>(
      keys.settings,
      (current) => current && { ...current, data: merge(current.data, body) },
    );
  const last = () => client.isMutating({ mutationKey }) === 1;

  const mutation = useMutation({
    mutationKey,
    scope: { id: 'save-settings' },
    mutationFn: async (body: EditSettings) => (await browserApi()).editSettings({ body }),
    onMutate: async (body) => {
      setFailure(null);
      await client.cancelQueries({ queryKey: keys.settings });
      const before = client.getQueryData<ApiResult<Settings>>(keys.settings)?.data;
      change(body);
      return { before };
    },
    onSuccess: (result) => {
      // With another save still to come, this answer is already out of date.
      if (!last()) return;
      client.setQueryData(keys.settings, result);
      // The shell shows the display name too.
      void client.invalidateQueries({ queryKey: keys.session });
    },
    onError: (error, body, context) => {
      setFailure(error);
      if (context?.before) change(reverse(context.before, body));
      if (last()) void client.invalidateQueries({ queryKey: keys.settings });
    },
  });

  return { ...mutation, failure };
}
