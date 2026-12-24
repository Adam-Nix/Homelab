import { useSuspenseQuery } from '@tanstack/react-query';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { browserApi } from '~/api/browser-client';
import type { Want } from '~/api/contract/account';
import type { AppRef } from '~/api/contract/catalogue';
import { queries } from '~/api/queries';
import { messages as appMessages } from '~/app/messages';
import { Button, ButtonLink } from '~/components/Button';
import { Icon } from '~/components/Icon';
import { State } from '~/components/Notice';
import { SavedCopy } from '~/components/SavedCopy';
import { Time } from '~/components/Time';
import { useToasts } from '~/components/Toasts';
import { SignedOutHint } from '~/features/auth/SignedOutHint';
import { PublicCaution } from '~/features/privacy-check/PublicCaution';
import { AppName } from '~/features/rack/RackLists';
import { categoryNames } from '~/messages/vocabulary';
import { useMyRack } from '~/offline/use-my-rack';
import styles from './WantsPage.module.css';
import { messages } from './messages';
import { type Installed, useWantList } from './use-want-list';

const text = messages.page;

export function WantsPage() {
  const { data: result } = useSuspenseQuery(queries.wants(browserApi));
  const { items } = result.data;
  const [installed, setInstalled] = useState<Installed | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  /** Where the row that just went was, so focus can move to what took its place. */
  const gone = useRef<{ id: string; index: number; installed: boolean } | null>(null);

  /** The app an undo has just put back. It returns under a new ID. */
  const restored = useRef<string | null>(null);
  const actions = useWantList({
    onGone: (want, outcome) => {
      const index = items.findIndex((one) => one.id === want.id);
      gone.current = { id: want.id, index, installed: outcome !== null };
      restored.current = null;
      setInstalled(outcome);
    },
    onRestored: (want) => {
      restored.current = want.app.id;
    },
  });

  useEffect(() => {
    const id = restored.current;
    if (!id || !items.some((want) => want.app.id === id)) return;
    restored.current = null;
    list.current?.querySelector<HTMLElement>(`[data-app="${id}"] h2`)?.focus();
  }, [items]);

  useEffect(() => {
    const left = gone.current;
    // The notice and the list update separately, so wait until the row has gone.
    if (!left || items.some((want) => want.id === left.id)) return;
    gone.current = null;
    if (left.installed) {
      notice.current?.focus();
      return;
    }
    const rows = list.current?.querySelectorAll<HTMLElement>('h2');
    const next = rows?.[Math.min(left.index, rows.length - 1)] ?? heading.current;
    next?.focus();
  }, [items, installed]);

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 ref={heading} tabIndex={-1}>
          {text.title}
        </h1>
        <p>{text.intro}</p>
      </header>
      <SavedCopy savedAt={result.savedAt} />
      {/* Always present, so that screen readers notice what arrives in it. */}
      <div role="status">
        {installed && (
          <div className={styles.installed} ref={notice} tabIndex={-1}>
            <Icon name="check" />
            <p>{installed.text}</p>
            <ButtonLink to="/my-rack">{text.seeRack}</ButtonLink>
          </div>
        )}
      </div>
      {/* Outside the status above, so that it is announced once. */}
      {installed?.added?.caution && (
        <Suspense>
          <AddedCaution key={installed.added.id} app={installed.added} />
        </Suspense>
      )}
      <SignedOutHint error={actions.error} />
      {items.length === 0 ? (
        <State
          icon="bookmark"
          title={text.emptyTitle}
          actions={
            <ButtonLink look="main" to="/explore" icon="explore">
              {appMessages.goExplore}
            </ButtonLink>
          }
        >
          <p>{text.emptyBody}</p>
        </State>
      ) : (
        <ul role="list" className={styles.list} aria-label={text.listLabel(items.length)} ref={list}>
          {items.map((want) => (
            <Row
              key={want.id}
              want={want}
              installing={actions.installing.has(want.id)}
              removing={actions.removing.has(want.id)}
              onInstall={() => actions.install(want)}
              onRemove={() => actions.remove(want)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

/** Only drawn after an install, which has already put your rack at hand. */
function AddedCaution({ app }: { app: AppRef }) {
  const { rack, edit } = useMyRack();
  const { say } = useToasts();
  return (
    <PublicCaution
      apps={[app]}
      visibility={rack.visibility}
      onLinkOnly={() =>
        void edit({ kind: 'rack', input: { visibility: 'link' } }).catch(() => say(text.linkFailed))
      }
    />
  );
}

interface RowProps {
  want: Want;
  installing: boolean;
  removing: boolean;
  onInstall: () => void;
  onRemove: () => void;
}

function Row({ want, installing, removing, onInstall, onRemove }: RowProps) {
  const { app, from, savedAt } = want;
  return (
    <li className={styles.row} data-app={app.id}>
      <span className={styles.plate}>
        <Icon name={app.category} />
      </span>
      <div className={styles.what}>
        <h2 tabIndex={-1}>
          <AppName app={app} />
        </h2>
        <p>
          {categoryNames[app.category]}
          {app.summary && `. ${app.summary}`}
        </p>
        <p className={styles.source}>
          {from ? (
            <span>
              {text.from} <Link to={`/@${from.handle}`}>{text.fromRack(from.displayName)}</Link>
            </span>
          ) : (
            <span>{text.noSource}</span>
          )}
          <span>
            {text.saved} <Time iso={savedAt} format="short" />
          </span>
        </p>
      </div>
      <div className={styles.actions}>
        <Button
          look="main"
          icon="check"
          busy={installing}
          aria-disabled={removing || undefined}
          aria-label={text.installLabel(app.name)}
          onClick={onInstall}
        >
          {text.install}
        </Button>
        <Button
          look="plain"
          icon="remove"
          busy={removing}
          aria-disabled={installing || undefined}
          aria-label={text.removeLabel(app.name)}
          onClick={onRemove}
        >
          {text.remove}
        </Button>
      </div>
    </li>
  );
}
