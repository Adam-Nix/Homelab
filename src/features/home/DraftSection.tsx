import { Suspense, lazy, useEffect, useId, useRef, useState } from 'react';
import type { AppRef, CatalogueApp } from '~/api/contract/catalogue';
import type { RackItem } from '~/api/contract/racks';
import { useSession } from '~/app/session';
import { useSite } from '~/app/site';
import { ButtonLink } from '~/components/Button';
import { useMediaQuery } from '~/components/hydration';
import { Hint } from '~/components/Notice';
import { useToasts } from '~/components/Toasts';
import type { DraftRack } from '~/features/draft/draft-rack';
import { useDraftRack } from '~/features/draft/use-draft-rack';
import { Rack } from '~/features/rack/Rack';
import { itemKey } from '~/features/rack/rack-item';
import { FinishChoice } from './FinishChoice';
import styles from './Home.module.css';
import { QuickAdd } from './QuickAdd';
import { messages } from './messages';
import { useHomeApps } from './use-home-apps';

// Only needed once a unit is opened.
const UnitEditor = lazy(() => import('./UnitEditor'));

/** Long ago, so nothing in a practice rack carries the "New" mark. */
const addedAt = new Date(0).toISOString();

const starterFrom = (apps: CatalogueApp[]): DraftRack => ({
  finish: 'charcoal',
  items: apps.map(({ images: _, ...app }) => ({ app, note: '' })),
});

const asRackItem = ({ app, note }: DraftRack['items'][number]): RackItem => ({
  id: app.id,
  app,
  note,
  addedAt,
  creditedTo: null,
});

export function DraftSection() {
  const apps = useHomeApps();
  const { draft, blocked, change, save } = useDraftRack(starterFrom(apps.starter));
  const items = draft.items.map(asRackItem);
  const { say } = useToasts();
  const session = useSession();
  const now = Date.parse(useSite().renderedAt);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const open = items.find((item) => itemKey(item) === openKey);
  const phone = useMediaQuery('(width < 48rem)');
  const detailsId = useId();
  const section = useRef<HTMLDivElement>(null);
  /** The unit whose drawer was opened, and where it sat then. */
  const opened = useRef<{ key: string; index: number } | null>(null);

  const toggle = (key: string) => {
    opened.current = { key, index: items.findIndex((item) => itemKey(item) === key) };
    setOpenKey(key === openKey ? null : key);
  };

  // When the drawer closes, focus goes back to its unit, wherever it has moved to.
  // Only if it was taken out does the one now in its old place get it.
  useEffect(() => {
    if (open || !opened.current) return;
    const { key, index } = opened.current;
    opened.current = null;
    const units = [...(section.current?.querySelectorAll<HTMLElement>('[data-unit]') ?? [])];
    const target =
      units.find((unit) => unit.dataset.unit === key) ?? units[Math.min(index, units.length - 1)];
    (target ?? section.current?.querySelector<HTMLElement>('#add-title'))?.focus();
  }, [open]);

  const add = (app: AppRef, note?: string) => {
    if (draft.items.some((item) => item.app.id === app.id)) return;
    change({ type: 'add', app, note });
    say(messages.add.added(app.name), {
      undo: () => {
        change({ type: 'remove', id: app.id });
        say(messages.editor.removed(app.name));
      },
    });
  };

  return (
    <div className={styles.try} ref={section}>
      <div className={styles.rack}>
        {session.person && <p className={styles.quiet}>{messages.yours.practice}</p>}
        <Rack
          label={messages.rack.label(items.length)}
          items={items}
          hardware={[]}
          finish={draft.finish}
          openKey={open ? openKey : null}
          detailsId={detailsId}
          onToggle={toggle}
          now={now}
        />
        <p className={styles.quiet} data-needs-script>
          {items.length === 0 && apps.error
            ? null
            : items.length > 0
              ? messages.rack.hint
              : messages.rack.empty}
        </p>
        <noscript>
          <p>{messages.rack.noScript}</p>
        </noscript>
        {blocked && <Hint tone="warning">{messages.rack.blocked}</Hint>}
        <FinishChoice value={draft.finish} onChange={(finish) => change({ type: 'finish', finish })} />
      </div>
      <div className={styles.controls} data-open={open && !phone ? true : undefined}>
        {open && (
          <Suspense fallback={null}>
            <UnitEditor
              key={open.id}
              id={detailsId}
              draft={draft}
              appId={open.id}
              phone={phone}
              change={change}
              onClose={() => setOpenKey(null)}
            />
          </Suspense>
        )}
        <QuickAdd
          offered={apps.common}
          pending={apps.pending}
          error={apps.error}
          busy={apps.busy}
          retry={apps.retry}
          ownIds={draft.items.map((item) => item.app.id)}
          onAdd={add}
        />
        {!session.person && (
          <section className={styles.keep} aria-labelledby="keep-title">
            <h2 id="keep-title">{messages.keep.title}</h2>
            <p>{messages.keep.adds}</p>
            {/* Signing up reads what is stored, so the untouched starter is stored on the way. */}
            <ButtonLink look="main" to="/sign-up" onClick={save}>
              {messages.keep.action}
            </ButtonLink>
            <p className={styles.quiet}>{messages.keep.privacy}</p>
          </section>
        )}
      </div>
    </div>
  );
}
