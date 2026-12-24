import type { AppRef } from '~/api/contract/catalogue';
import type { Visibility } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import { messages } from './messages';
import styles from './PublicCaution.module.css';

interface PublicCautionProps {
  app: Pick<AppRef, 'caution'>;
  visibility: Visibility;
  onLinkOnly: () => void;
  busy?: boolean;
}

/** A gentle word about listing a password manager or remote access in public. It blocks nothing. */
export function PublicCaution({ app, visibility, onLinkOnly, busy }: PublicCautionProps) {
  if (!app.caution || visibility !== 'public') return null;
  return (
    <div className={styles.caution}>
      <Hint tone="warning">{messages.caution[app.caution]}</Hint>
      <Button busy={busy} onClick={onLinkOnly}>
        {messages.linkOnly}
      </Button>
    </div>
  );
}
