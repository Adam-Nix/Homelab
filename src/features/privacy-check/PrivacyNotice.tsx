import { Button } from '~/components/Button';
import { messages } from './messages';
import type { PrivacyCheck } from './use-privacy-check';

/** The "Save anyway" button, shown once a warning has held a save back. */
export function SaveAnyway({
  privacy,
  busy,
  onSaved,
}: {
  privacy: PrivacyCheck;
  busy?: boolean;
  onSaved?: () => void;
}) {
  if (!privacy.canSaveAnyway) return null;
  return (
    <Button
      busy={busy}
      onClick={() => {
        void privacy.saveAnyway().then((saved) => saved && onSaved?.());
      }}
    >
      {messages.saveAnyway}
    </Button>
  );
}
