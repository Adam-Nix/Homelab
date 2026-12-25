import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { browserApi } from '~/api/browser-client';
import type { EmailLinkInput } from '~/api/contract/account';
import { readMockOutbox } from '~/api/mock-outbox';
import { useSite } from '~/app/site';

/** Asks for a sign-in link, and in practice mode reads it back from the outbox. */
export function useEmailLink() {
  const { mock } = useSite();
  // The last link that went. A second try must not take away what the first one said.
  const [sent, setSent] = useState<{
    expiresAt: string;
    mailed: boolean;
    link?: string | null;
    input: EmailLinkInput;
  }>();
  const send = useMutation({
    mutationFn: async (input: EmailLinkInput) => {
      const { data } = await (await browserApi()).sendEmailLink({ body: input });
      const link = mock ? await readMockOutbox(input.email).catch(() => null) : undefined;
      return { ...data, link, input };
    },
    onSuccess: setSent,
  });
  const reset = () => {
    setSent(undefined);
    send.reset();
  };
  return { ...send, sent, reset };
}
