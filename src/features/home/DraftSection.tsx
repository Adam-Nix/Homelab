import { useQuery } from '@tanstack/react-query';
import { Suspense, lazy, useEffect, useId, useRef, useState } from 'react';
import { browserApi } from '~/api/browser-client';
import type { AppRef, CatalogueApp } from '~/api/contract/catalogue';
import type { RackItem } from '~/api/contract/racks';
import { useSession } from '~/app/session';
import { useSite } from '~/app/site';
import { ButtonLink } from '~/components/Button';
import { Choice } from '~/components/Field';
import { useMediaQuery } from '~/components/hydration';
import { Hint } from '~/components/Notice';
import { useToasts } from '~/components/Toasts';
import type { DraftRack } from '~/features/draft/draft-rack';
import { useDraftRack } from '~/features/draft/use-draft-rack';
import { Rack } from '~/features/rack/Rack';
import { itemKey } from '~/features/rack/rack-item';
import { finishNames } from '~/messages/vocabulary';
import styles from './Home.module.css';
import { QuickAdd } from './QuickAdd';
import { messages } from './messages';
import { homeQueries } from './queries';

// Only needed once a unit is opened.
const UnitEditor = lazy(() => import('./UnitEditor'));

const starterSlugs = ['jellyfin', 'home-assistant', 'pi-hole'];
/** Long ago, so nothing in a practice rack carries the "New" mark. */
const addedAt = new Date(0).toISOString();

const starterFrom = (apps: CatalogueApp[]): DraftRack => ({
  finish: 'charcoal',
  items: starterSlugs.flatMap((slug) => {
    const found = apps.find((app) => app.slug === slug);
    if (!found) return [];
    const { images: _, ...app } = found;
    return [{ app, note: '' }];
  }),
});

const asRackItem = ({ app, note }: DraftRack['items'][number]): RackItem => ({
  id: app.id,
  app,
  note,
  addedAt,
  creditedTo: null,
});

export function DraftSection() {
  const catalogue = useQuery(homeQueries.catalogue(browserApi));
  const apps = catalogue.data?.data.items;
  const { draft, blocked, change, save } = useDraftRack(starterFrom(apps ?? []));
  const items = draft.items.map(asRackItem);
  const { say } = useToasts();
  const session = useSession();
  const now = Date.parse(useSite().renderedAt);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const open = items.find((item) => itemKey(item) === openKey);
  const phone = useMediaQuery('(width < 48rem)');
  const detailsId = useId();
  const section = useRef<HTMLDivElement>(null);
  const lastIndex = useRef<number | null>(null);

  const toggle = (key: string) => {
    lastIndex.current = items.findIndex((item) => itemKey(item) === key);
    setOpenKey(key === openKey ? null : key);
  };

  // When the drawer closes, focus goes back to its unit, or the one that took its place.
  useEffect(() => {
    if (open || lastIndex.current === null) return;
    const units = section.current?.querySelectorAll<HTMLElement>('[data-unit]') ?? [];
    const target = units[Math.min(lastIndex.current, units.length - 1)];
    lastIndex.current = null;
    (target ?? section.current?.querySelector<HTMLElement>('#add-title'))?.focus();
  }, [open]);

  const add = (app: AppRef, note?: string) => {
    if (draft.items.some((item) => item.app.id === app.id)) return;
    change({ type: 'add', app, note });
    say(messages.add.added(app.name), { undo: () => change({ type: 'remove', id: app.id }) });
  };

  return (
    <div className={styles.try} ref={section}>
      <div className={styles.rack}>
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
        <p className={styles.quiet}>{items.length > 0 ? messages.rack.hint : messages.rack.empty}</p>
        {blocked && <Hint tone="warning">{messages.rack.blocked}</Hint>}
      </div>
      <div className={styles.controls}>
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
          apps={apps}
          error={catalogue.error}
          busy={catalogue.isFetching}
          retry={() => void catalogue.refetch()}
          ownIds={draft.items.map((item) => item.app.id)}
          onAdd={add}
        />
        <div data-needs-script>
          <Choice
            legend={messages.finish.legend}
            name="finish"
            value={draft.finish}
            options={(['charcoal', 'beige'] as const).map((value) => ({ value, label: finishNames[value] }))}
            onChange={(finish) => change({ type: 'finish', finish })}
          />
          <p className={styles.quiet}>{messages.finish.more}</p>
        </div>
        {session.person ? (
          <p className={styles.keep}>{messages.yours.practice}</p>
        ) : (
          <section className={styles.keep} aria-labelledby="keep-title">
            <h2 id="keep-title">{messages.keep.title}</h2>
            <p>{messages.keep.adds}</p>
            {/* Signing up reads what is stored, so the untouched starter is stored on the way. An empty one would hide the starter for good. */}
            <ButtonLink look="main" to="/sign-up" onClick={() => items.length > 0 && save()}>
              {messages.keep.action}
            </ButtonLink>
            <p className={styles.quiet}>{messages.keep.privacy}</p>
          </section>
        )}
      </div>
    </div>
  );
}
