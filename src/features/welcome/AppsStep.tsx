import { useQuery } from '@tanstack/react-query';
import { Suspense, lazy, useState } from 'react';
import { browserApi } from '~/api/browser-client';
import type { AppRef, CatalogueApp } from '~/api/contract/catalogue';
import type { AddItem } from '~/api/contract/racks';
import { queries } from '~/api/queries';
import { Button } from '~/components/Button';
import { Icon } from '~/components/Icon';
import { Hint } from '~/components/Notice';
import { Bone, Skeleton } from '~/components/Skeleton';
import type { MyRackState, RackEdit } from '~/offline/rack-edit';
import { describeError } from '../auth/describe-error';
import { looksPrivate } from '../settings/privacy';
import { messages } from './messages';
import { useDraftImport } from './use-draft-import';
import styles from './welcome.module.css';

const AppPicker = lazy(() => import('../add-app/AppPicker'));
const ComposeImport = lazy(() => import('../compose-import/ComposeImport'));

const text = messages.apps;

/** What people most often start with, in the order shown. */
const common = [
  'jellyfin',
  'immich',
  'home-assistant',
  'pi-hole',
  'adguard-home',
  'nextcloud',
  'vaultwarden',
  'paperless-ngx',
  'uptime-kuma',
  'syncthing',
  'plex',
  'portainer',
  'audiobookshelf',
  'navidrome',
  'nginx-proxy-manager',
  'tailscale',
  'frigate',
  'mealie',
];

/** The catalogue comes in pages, and the common apps are spread over two. */
function useCommonApps() {
  const first = useQuery(queries.apps(browserApi, { limit: 60 }));
  const cursor = first.data?.data.nextCursor ?? undefined;
  const rest = useQuery({ ...queries.apps(browserApi, { limit: 60, cursor }), enabled: Boolean(cursor) });
  const all = [...(first.data?.data.items ?? []), ...(rest.data?.data.items ?? [])];
  return {
    apps: common.flatMap((slug) => all.find((app) => app.slug === slug) ?? []),
    loading: first.isPending || (Boolean(cursor) && rest.isPending),
    failed: first.isError || rest.isError,
  };
}

export function AppsStep({ mine }: { mine: MyRackState }) {
  const { apps, loading, failed } = useCommonApps();
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<'search' | 'compose' | null>(null);
  const draft = useDraftImport(mine.edit);
  const { items } = mine.rack;
  const ownAppIds = items.map((item) => item.app.id);

  async function change(key: string, edit: () => Promise<unknown>, done: string) {
    if (busy) return;
    setBusy(key);
    setError(null);
    try {
      await edit();
      setSaid(done);
    } catch (problem) {
      setError(describeError(problem));
    }
    setBusy(null);
  }

  async function takeOut(app: CatalogueApp, itemId: string) {
    const { rack } = await mine.edit({ kind: 'remove', itemId });
    // It was picked a moment ago by mistake, so it is not something they gave up on.
    const stopped = rack.stopped.find((one) => one.app.id === app.id);
    if (stopped) await mine.edit({ kind: 'forget', stoppedId: stopped.id });
  }

  const toggle = (app: CatalogueApp) => {
    const item = items.find((one) => one.app.id === app.id);
    if (item) void change(app.id, () => takeOut(app, item.id), text.removed(app.name));
    else {
      const add: RackEdit = { kind: 'add', input: { appId: app.id }, app };
      void change(app.id, () => mine.edit(add), text.added(app.name));
    }
  };

  const pick = (input: AddItem, app: AppRef) =>
    void change(app.id, () => mine.edit({ kind: 'add', input, app }), text.added(app.name));

  const confirm = (chosen: AppRef[]) =>
    void change(
      'compose',
      () =>
        mine.edit({
          kind: 'import',
          items: chosen.map((app) => ({
            app,
            input: app.slug ? { appId: app.id } : { custom: { name: app.name, category: app.category } },
          })),
        }),
      messages.apps.count(chosen.length + items.length),
    );

  return (
    <>
      <p>{text.lead}</p>
      {draft.result && !draft.result.error && <Hint>{text.draft(draft.result.added)}</Hint>}
      {Boolean(draft.result?.error) && (
        <div className={styles.actions} role="alert">
          <Hint tone="error">
            {text.draftFailed} {!looksPrivate(draft.result?.error) && describeError(draft.result?.error)}
          </Hint>
          <Button busy={draft.busy} onClick={() => void draft.retry(true, looksPrivate(draft.result?.error))}>
            {text.draftRetry}
          </Button>
          <Button busy={draft.busy} onClick={() => void draft.retry(false)}>
            {text.draftWithoutNotes}
          </Button>
        </div>
      )}
      {loading && (
        <Skeleton label={text.loading}>
          <Bone size="unit" />
          <Bone size="unit" />
          <Bone size="unit" />
        </Skeleton>
      )}
      {failed && <Hint tone="error">{text.failed}</Hint>}
      <ul role="list" aria-label={text.common} className={styles.grid}>
        {apps.map((app) => {
          const picked = ownAppIds.includes(app.id);
          return (
            <li key={app.id}>
              <button
                type="button"
                className={styles.pick}
                aria-pressed={picked}
                aria-busy={busy === app.id || undefined}
                onClick={() => toggle(app)}
              >
                <Icon name={app.category} />
                <span>{app.name}</span>
                {picked && <Icon name="check" />}
              </button>
            </li>
          );
        })}
      </ul>
      <p role="status">
        {said} {text.count(items.length)}
      </p>
      {error && <Hint tone="error">{error}</Hint>}
      <div className={styles.more}>
        <div className={styles.actions}>
          <Button
            icon="explore"
            aria-expanded={open === 'search'}
            onClick={() => setOpen(open === 'search' ? null : 'search')}
          >
            {text.search}
          </Button>
          <Button
            icon="documents"
            aria-expanded={open === 'compose'}
            onClick={() => setOpen(open === 'compose' ? null : 'compose')}
          >
            {text.compose}
          </Button>
        </div>
        <Suspense
          fallback={
            <Skeleton label={text.loading}>
              <Bone size="unit" />
            </Skeleton>
          }
        >
          {open === 'search' && (
            <div>
              <AppPicker ownAppIds={ownAppIds} onPick={pick} busy={busy !== null} />
            </div>
          )}
          {open === 'compose' && (
            <div>
              <ComposeImport ownAppIds={ownAppIds} onConfirm={confirm} busy={busy !== null} />
            </div>
          )}
        </Suspense>
      </div>
    </>
  );
}
