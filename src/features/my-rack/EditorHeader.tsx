import { Suspense, lazy, useState } from 'react';
import type { MyRack } from '~/api/contract/racks';
import { Button, ButtonLink } from '~/components/Button';
import styles from './EditorPage.module.css';
import { messages } from './messages';

const ShareDialog = lazy(() => import('~/features/rack/ShareDialog'));

export function EditorHeader({ rack }: { rack: MyRack }) {
  const [sharing, setSharing] = useState(false);
  return (
    <header className={styles.head}>
      <div className={styles.title}>
        <h1 tabIndex={-1}>{messages.title}</h1>
        <p className={styles.count}>{messages.count(rack.items.length)}</p>
        <ButtonLink look="plain" to="/my-homelab/preview">
          {messages.preview}
        </ButtonLink>
      </div>
      <div className={styles.actions}>
        <ButtonLink look="main" to="/my-homelab/add" icon="add">
          {messages.add}
        </ButtonLink>
        <Button icon="share" onClick={() => setSharing(true)} data-needs-script>
          {messages.share}
        </Button>
        <ButtonLink to="/my-homelab/import" icon="documents">
          {messages.import}
        </ButtonLink>
      </div>
      <Suspense>{sharing && <ShareDialog rack={rack} onClose={() => setSharing(false)} />}</Suspense>
    </header>
  );
}
