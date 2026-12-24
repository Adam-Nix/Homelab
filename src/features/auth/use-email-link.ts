import { useMutation } from '@tanstack/react-query';
import { browserApi } from '~/api/browser-client';
import type { EmailLinkInput } from '~/api/contract/account';
import { readMockOutbox } from '~/api/mock-outbox';
import { useSite } from '~/app/site';

/** Asks for a sign-in link, and in practice mode reads it back from the outbox. */
export function useEmailLink() {
  const { mock } = useSite();
  return useMutation({
    mutationFn: async (input: EmailLinkInput) => {
      const { data } = await (await browserApi()).sendEmailLink({ body: input });
      const link = mock ? await readMockOutbox(input.email).catch(() => null) : undefined;
      return { expiresAt: data.expiresAt, link, input };
    },
  });
}
