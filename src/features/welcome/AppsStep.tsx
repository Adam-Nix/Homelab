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

/** A change that was refused, and the app it was for, if it was for one. */
export interface Unsaved {
  key: string;
  name: string | null;
  error: unknown;
}

interface Props {
  mine: MyRackState;
  before: ReadonlySet<string>;
  /** Kept by the page, so that a refusal is still said after this step is left. */
  onUnsaved: (change: (all: Unsaved[]) => Unsaved[]) => void;
}

export function AppsStep({ mine, before, onUnsaved }: Props) {
  const { apps, loading, failed } = useCommonApps();
  /** One entry for each change not yet saved, so the same app can be here twice. */
  const [pending, setPending] = useState<string[]>([]);
  const [said, setSaid] = useState('');
  const [open, setOpen] = useState<'search' | 'compose' | null>(null);
  /** What became of the last compose file, said where its panel was. */
  const [imported, setImported] = useState<string | null>(null);
  const importedNote = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (imported) importedNote.current?.focus();
  }, [imported]);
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

  /**
   * Nothing is held back while an earlier change is on its way: the queue takes each
   * one at once, shows it, and sends them in order.
   * `done` is said with the count it led to, in one go, so that neither is heard with an old other.
   */
  async function change(
    key: string,
    name: string | null,
    edit: () => Promise<{ rack: MyRack }>,
    done: string,
  ) {
    setPending((all) => [...all, key]);
    onUnsaved((all) => all.filter((one) => one.key !== key));
    try {
      const { rack } = await edit();
      setSaid(`${done} ${text.count(rack.items.length)}`.trim());
    } catch (error) {
      onUnsaved((all) => [...all.filter((one) => one.key !== key), { key, name, error }]);
    }
    setPending((all) => all.toSpliced(all.indexOf(key), 1));
  }

  async function takeOut(app: CatalogueApp, itemId: string) {
    const { rack } = await mine.edit({ kind: 'remove', itemId });
    // It was picked a moment ago by mistake, so it is not something they gave up on.
    const stopped = rack.stopped.find((one) => one.app.id === app.id);
    return stopped ? mine.edit({ kind: 'forget', stoppedId: stopped.id }) : { rack };
  }

  const linkOnly = () =>
    void change('visibility', null, () => mine.edit({ kind: 'rack', input: { visibility: 'link' } }), '');

  const toggle = (app: CatalogueApp) => {
    const item = items.find((one) => one.app.id === app.id);
    if (item) void change(app.id, app.name, () => takeOut(app, item.id), text.removed(app.name));
    else {
      const add: RackEdit = { kind: 'add', input: { appId: app.id }, app };
      void change(app.id, app.name, () => mine.edit(add), text.added(app.name));
    }
  };

  const pick = (input: AddItem, app: AppRef) =>
    void change(app.id, app.name, () => mine.edit({ kind: 'add', input, app }), text.added(app.name));

  const confirm = (chosen: AppRef[]) => {
    setImported(null);
    const items = chosen.map((app) => ({ app, input: addInputFor(app, app.slug === null) }));
    const send = async () => {
      const { rack, status } = await mine.edit({ kind: 'import', items });
      const added = chosen.filter((app) =>
        rack.items.some((item) => item.app.id === app.id || item.app.name === app.name),
      ).length;
      setOpen((now) => (now === 'compose' ? null : now));
      setImported(text.imported(added, chosen.length, status === 'waiting'));
      return { rack };
    };
    void change('compose', null, send, '');
  };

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
                aria-busy={pending.includes(app.id) || undefined}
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
      <div className={styles.more}>
        {imported && (
          <div ref={importedNote} tabIndex={-1}>
            <Hint>{imported}</Hint>
          </div>
        )}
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
            onClick={() => {
              setImported(null);
              setOpen(open === 'compose' ? null : 'compose');
            }}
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
              <AppPicker ownAppIds={ownAppIds} onPick={pick} busy={pending.length > 0} />
            </div>
          )}
          {open === 'compose' && (
            <div>
              <ComposeImport
                ownAppIds={ownAppIds}
                onConfirm={confirm}
                busy={pending.length > 0}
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
