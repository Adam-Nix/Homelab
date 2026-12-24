import { useSuspenseQuery } from '@tanstack/react-query';
import { browserApi } from '~/api/browser-client';
import { queries } from '~/api/queries';
import { useSite } from '~/app/site';
import { Button } from '~/components/Button';
import { useHydrated } from '~/components/hydration';
import { CopyField } from '../rack/ShareDialog';
import { Finishes } from './Finishes';
import styles from './invite.module.css';
import { messages } from './messages';

export function InvitePage() {
  const { data } = useSuspenseQuery(queries.invite(browserApi));
  const { code, joined, finishesUnlocked } = data.data;
  const { origin } = useSite();
  const canShare = useHydrated() && 'share' in navigator;
  const url = `${origin}/join/${code}`;

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>{messages.title}</h1>
        <p className={styles.big}>{messages.lead}</p>
      </header>
      <section className={styles.panel} aria-labelledby="yours">
        <h2 id="yours">{messages.yours}</h2>
        <CopyField label={messages.link} value={url} action={messages.copyLink} />
        <CopyField label={messages.code} value={code} action={messages.copyCode} />
        {canShare && (
          <Button
            icon="share"
            onClick={() => {
              // Closing the system sheet rejects the promise. That is a choice, not a fault.
              navigator.share({ url, title: messages.shareTitle }).catch(() => undefined);
            }}
          >
            {messages.share}
          </Button>
        )}
        <p>{messages.rackLine}</p>
      </section>
      <div className={styles.side}>
        <h2>{messages.joinedTitle}</h2>
        <p className={styles.count}>{messages.joined(joined)}</p>
        <p>{messages.get}</p>
        <Finishes />
        <p>{finishesUnlocked ? messages.unlocked : messages.locked}</p>
      </div>
    </div>
  );
}
