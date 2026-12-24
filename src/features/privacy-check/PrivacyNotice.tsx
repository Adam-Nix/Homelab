import { Button } from '~/components/Button';
import { messages } from './messages';
import type { PrivacyCheck, Send } from './use-privacy-check';

/** The "Save anyway" button, shown once a warning has held a save back. */
export function SaveAnyway({ privacy, send, busy }: { privacy: PrivacyCheck; send: Send; busy?: boolean }) {
  if (!privacy.canSaveAnyway) return null;
  return (
    <Button
      busy={busy}
      onClick={(event) => {
        // This button is about to go, so focus moves to the text it was asking about.
        event.currentTarget.form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
        // Whoever gave us `send` shows any other failure.
        privacy.saveAnyway(send).catch(() => undefined);
      }}
    >
      {messages.saveAnyway}
    </Button>
  );
}
