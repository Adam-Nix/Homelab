import { useMutation, useQueryClient } from '@tanstack/react-query';
import { browserApi } from '~/api/browser-client';
import type { EditSettings } from '~/api/contract/account';
import { keys } from '~/api/queries';

export function useSaveSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: EditSettings) => (await browserApi()).editSettings({ body }),
    onSuccess: (result) => {
      client.setQueryData(keys.settings, result);
      // The shell shows the display name too.
      void client.invalidateQueries({ queryKey: keys.session });
    },
  });
}
