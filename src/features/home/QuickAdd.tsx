import { Component, type ReactNode, Suspense, lazy, useEffect, useRef, useState } from 'react';
import type { AppRef, CatalogueApp } from '~/api/contract/catalogue';
import type { AddItem } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import { Bone, Skeleton } from '~/components/Skeleton';
import { Failed } from './Failed';
import styles from './Home.module.css';
import { messages } from './messages';

const AppPicker = lazy(() => import('~/features/add-app/AppPicker'));

const text = messages.add;
const common = [
  'immich',
  'vaultwarden',
  'nextcloud',
  'adguard-home',
  'uptime-kuma',
  'paperless-ngx',
  'plex',
  'syncthing',
];

interface QuickAddProps {
  apps: CatalogueApp[] | undefined;
  error: Error | null;
  busy: boolean;
  retry: () => void;
  ownIds: string[];
  onAdd: (app: AppRef, note?: string) => void;
}

export function QuickAdd({ apps, error, busy, retry, ownIds, onAdd }: QuickAddProps) {
  const [searching, setSearching] = useState(false);
  const offered = common.flatMap((slug) => apps?.find((app) => app.slug === slug) ?? []);
  const pick = (input: AddItem, app: AppRef) => onAdd(app, input.note);

  return (
    <section className={styles.add} aria-labelledby="add-title" data-needs-script>
      <h2 id="add-title">{text.title}</h2>
      {!apps && error && <Failed error={error} busy={busy} retry={retry} />}
      {!apps && !error && (
        <Skeleton label={messages.failed.loading}>
          <Bone size="unit" />
          <Bone size="unit" />
        </Skeleton>
      )}
      <ul role="list" className={styles.common}>
        {offered.map((app) => {
          const own = ownIds.includes(app.id);
          return (
            <li key={app.id}>
              <Button icon={own ? 'check' : 'add'} aria-disabled={own} onClick={() => !own && onAdd(app)}>
                {app.name}
                {own && <span className="visuallyHidden">{text.inRack}</span>}
              </Button>
            </li>
          );
        })}
      </ul>
      {searching ? (
        <PickerBoundary>
          <Suspense fallback={<p role="status">{text.searching}</p>}>
            <Focused>
              <AppPicker ownAppIds={ownIds} onPick={pick} />
            </Focused>
          </Suspense>
        </PickerBoundary>
      ) : (
        <Button look="plain" icon="explore" onClick={() => setSearching(true)}>
          {text.search}
        </Button>
      )}
    </section>
  );
}

/** The button that asked for the search box has gone, so focus moves into the box. */
function Focused({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.querySelector('input')?.focus(), []);
  return <div ref={ref}>{children}</div>;
}

/** The search box loads on demand, so losing the connection must not take the page with it. */
class PickerBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? <Hint tone="error">{text.searchFailed}</Hint> : this.props.children;
  }
}
