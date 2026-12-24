import { useQuery } from '@tanstack/react-query';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { browserApi } from '~/api/browser-client';
import type { AppRef, CatalogueApp } from '~/api/contract/catalogue';
import type { AddItem, MyRack } from '~/api/contract/racks';
import { queries } from '~/api/queries';
import { Button } from '~/components/Button';
import { useHydrated } from '~/components/hydration';
import { Icon } from '~/components/Icon';
import { Hint } from '~/components/Notice';
import { Bone, Skeleton } from '~/components/Skeleton';
import type { MyRackState, RackEdit } from '~/offline/rack-edit';
import { ProblemHint } from '../auth/ProblemHint';
import { addInputFor } from '../add-app/custom-app';
import { DraftHeld } from './DraftHeld';
import { PublicCaution } from '../privacy-check/PublicCaution';
import { messages } from './messages';
import { UnwrittenNotes } from './UnwrittenNotes';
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

export function AppsStep({ mine, before }: { mine: MyRackState; before: ReadonlySet<string> }) {
  const { apps, loading, failed } = useCommonApps();
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [open, setOpen] = useState<'search' | 'compose' | null>(null);
  const draft = useDraftImport(mine);
  const hydrated = useHydrated();
  const addedNote = useRef<HTMLDivElement>(null);
  const { added, stuck } = draft;
  const wasStuck = useRef(false);
  // The buttons that were pressed go when the apps arrive, so focus moves to what says so.
  useEffect(() => {
    if (wasStuck.current && !stuck && added > 0) addedNote.current?.focus();
    wasStuck.current = stuck;
  }, [added, stuck]);
  const { items } = mine.rack;
  const ownAppIds = items.map((item) => item.app.id);
  const listed = items.map((item) => item.app);
  // Said once on this step: the compose review keeps quiet while the note below is showing.
  const noted = mine.rack.visibility === 'public' && listed.some((app) => app.caution);

  /** `done` is said with the count it led to, in one go, so that neither is heard with an old other. */
  async function change(key: string, edit: () => Promise<{ rack: MyRack }>, done: string) {
    if (busy) return;
    setBusy(key);
    setError(null);
    try {
      const { rack } = await edit();
      setSaid(`${done} ${text.count(rack.items.length)}`.trim());
    } catch (problem) {
      setError(problem);
    }
    setBusy(null);
  }

  async function takeOut(app: CatalogueApp, itemId: string) {
    const { rack } = await mine.edit({ kind: 'remove', itemId });
    // It was picked a moment ago by mistake, so it is not something they gave up on.
    const stopped = rack.stopped.find((one) => one.app.id === app.id);
    return stopped ? mine.edit({ kind: 'forget', stoppedId: stopped.id }) : { rack };
  }

  const linkOnly = () =>
    void change('visibility', () => mine.edit({ kind: 'rack', input: { visibility: 'link' } }), '');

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
          items: chosen.map((app) => ({ app, input: addInputFor(app, app.slug === null) })),
        }),
      '',
    );

  return (
    <>
      <p>{text.lead}</p>
      {draft.added > 0 && (
        <div ref={addedNote} tabIndex={-1}>
          <Hint>{text.draft(draft.added)}</Hint>
        </div>
      )}
      {draft.stuck && <DraftHeld draft={draft} />}
      <UnwrittenNotes draft={draft} onChosen={() => addedNote.current?.focus()} />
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
          // Taking these out here would lose their notes, so they are only shown.
          const kept = picked && before.has(app.id);
          return (
            <li key={app.id}>
              <button
                type="button"
                className={styles.pick}
                disabled={!hydrated}
                aria-pressed={picked}
                aria-busy={busy === app.id || undefined}
                aria-disabled={kept || undefined}
                onClick={() => (kept ? undefined : toggle(app))}
              >
                <Icon name={app.category} />
                <span>
                  {app.name}
                  {kept && <small>{text.already}</small>}
                </span>
                {picked && <Icon name="check" />}
              </button>
            </li>
          );
        })}
      </ul>
      <p>{text.count(items.length)}</p>
      {/* Only what was just done is announced. The count above changes before it is known. */}
      <p role="status" className="visuallyHidden">
        {said}
      </p>
      <PublicCaution apps={listed} visibility={mine.rack.visibility} onLinkOnly={linkOnly} />
      {error !== null && <ProblemHint error={error} />}
      <div className={styles.more}>
        <div className={styles.actions}>
          <Button
            icon="explore"
            disabled={!hydrated}
            aria-expanded={open === 'search'}
            onClick={() => setOpen(open === 'search' ? null : 'search')}
          >
            {text.search}
          </Button>
          <Button
            icon="documents"
            disabled={!hydrated}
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
              <ComposeImport
                ownAppIds={ownAppIds}
                onConfirm={confirm}
                busy={busy !== null}
                visibility={mine.rack.visibility}
                noted={noted}
                onLinkOnly={linkOnly}
              />
            </div>
          )}
        </Suspense>
      </div>
    </>
  );
}
