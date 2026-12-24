import { useSuspenseQuery } from '@tanstack/react-query';
import { Suspense, lazy, useEffect, useId, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { browserApi } from '~/api/browser-client';
import type { Rack as RackData } from '~/api/contract/racks';
import { queries } from '~/api/queries';
import { useSession } from '~/app/session';
import { useSite } from '~/app/site';
import { Button, ButtonLink } from '~/components/Button';
import { Dialog } from '~/components/Dialog';
import { useMediaQuery } from '~/components/hydration';
import { State } from '~/components/Notice';
import { SavedCopy } from '~/components/SavedCopy';
import { Time } from '~/components/Time';
import { Rack } from './Rack';
import { ChangeList, Panel, StoppedList } from './RackLists';
import styles from './RackPage.module.css';
import { Drawer, UnitDetails } from './UnitDetails';
import { messages } from './messages';
import { itemKey } from './rack-item';
import { usePersonActions } from './use-person-actions';

// Fetched on first use, to keep what a visitor downloads small.
const ReportDialog = lazy(() => import('./ReportDialog'));
const ShareDialog = lazy(() => import('./ShareDialog'));

const parameter = 'app';

/** Which unit is open lives in the address, so it can be shared and "back" closes it. */
function useOpenUnit() {
  const [search] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const openKey = search.get(parameter);

  const show = (key: string | null) => {
    const next = new URLSearchParams(search);
    if (key) next.set(parameter, key);
    else next.delete(parameter);
    void navigate(
      { search: next.toString() },
      { replace: openKey !== null, preventScrollReset: true, state: location.state as unknown },
    );
  };
  return { openKey, show };
}

export function RackPage({ handle, linkKey }: { handle: string; linkKey?: string }) {
  const { data: result } = useSuspenseQuery(queries.rack(browserApi, handle, linkKey));
  const rack = result.data;
  const { owner, items } = rack;
  const site = useSite();
  const now = Date.parse(site.renderedAt);
  const { openKey, show } = useOpenUnit();
  const open = items.find((item) => itemKey(item) === openKey) ?? null;
  const phone = useMediaQuery('(width < 48rem)');
  const detailsId = useId();
  const page = useRef<HTMLDivElement>(null);
  const opened = useRef(openKey);

  // Beside the rack, focus follows the drawer out and goes back to its unit when it closes.
  useEffect(() => {
    const previous = opened.current;
    if (previous === openKey) return;
    opened.current = openKey;
    if (phone) return;
    const target = openKey
      ? page.current?.querySelector<HTMLElement>(`[id="${CSS.escape(detailsId)}"] h2`)
      : page.current?.querySelector<HTMLElement>(`[data-unit="${CSS.escape(previous ?? '')}"]`);
    target?.focus({ preventScroll: openKey === null });
  }, [openKey, phone, detailsId]);

  const details = open && <UnitDetails item={open} rack={rack} />;

  return (
    <div className={styles.page} data-open={open && !phone ? true : undefined} ref={page}>
      <header className={styles.who}>
        <Who rack={rack} />
      </header>
      <div className={styles.rack}>
        <SavedCopy savedAt={result.savedAt} />
        <Rack
          label={messages.rackLabel(owner.displayName, items.length)}
          items={items}
          hardware={rack.hardware}
          finish={rack.finish}
          openKey={open ? openKey : null}
          detailsId={detailsId}
          onToggle={(key) => show(key === openKey ? null : key)}
          now={now}
        />
        {items.some((item) => item.note) && <p className={styles.key}>{messages.lampKey}</p>}
        {items.length === 0 && <EmptyRack rack={rack} />}
      </div>
      {open && !phone && (
        <div className={styles.details}>
          <Drawer key={open.id} id={detailsId} title={open.app.name} onClose={() => show(null)}>
            {details}
          </Drawer>
        </div>
      )}
      {open && phone && (
        <Dialog shape="sheet" title={open.app.name} onClose={() => show(null)}>
          {details}
        </Dialog>
      )}
      <div className={styles.context}>
        <Panel title={messages.stopped.title}>
          <StoppedList stopped={rack.stopped} name={owner.displayName} />
        </Panel>
        <Panel title={messages.changes.title}>
          <ChangeList changes={rack.changes} />
        </Panel>
      </div>
    </div>
  );
}

function EmptyRack({ rack }: { rack: RackData }) {
  const text = messages.empty;
  const { isOwner } = rack.viewer;
  return (
    <State
      icon="rack"
      title={text.title}
      actions={
        isOwner && (
          <ButtonLink look="main" to="/my-rack/add" icon="add">
            {text.add}
          </ButtonLink>
        )
      }
    >
      <p>{isOwner ? text.owner : text.visitor(rack.owner.displayName)}</p>
    </State>
  );
}

function Who({ rack }: { rack: RackData }) {
  const { owner, viewer, items, followers, visibility } = rack;
  return (
    <>
      <h1>{messages.title(owner.displayName)}</h1>
      {owner.bio && <p className={styles.bio}>{owner.bio}</p>}
      <p className={styles.stats}>
        <span>{messages.stats.apps(items.length)}</span>
        <span>{messages.stats.followers(followers)}</span>
        <span>
          {messages.stats.since} <Time iso={owner.joinedAt} format="month" />
        </span>
        {owner.sample && <span className={styles.sample}>{messages.sample}</span>}
      </p>
      {viewer.isOwner && visibility === 'private' && <p>{messages.yoursPrivate}</p>}
      {viewer.isOwner && visibility === 'link' && <p>{messages.yoursLink}</p>}
      <Actions rack={rack} />
    </>
  );
}

function Actions({ rack }: { rack: RackData }) {
  const { person } = useSession();
  const { owner, viewer } = rack;
  const { pending, run } = usePersonActions(rack);
  const [dialog, setDialog] = useState<'share' | 'report' | null>(null);
  const menuId = useId();
  const close = () => setDialog(null);
  const busyFollowing = pending === 'follow' || pending === 'unfollow';

  return (
    <div className={styles.actions} data-print="hide">
      {viewer.isOwner ? (
        <ButtonLink look="main" to="/my-rack" icon="edit">
          {messages.edit}
        </ButtonLink>
      ) : (
        <Button
          look={viewer.isFollowing ? 'outline' : 'main'}
          icon={viewer.isFollowing ? 'check' : 'add'}
          busy={busyFollowing}
          onClick={() => run(viewer.isFollowing ? 'unfollow' : 'follow')}
          aria-pressed={viewer.isFollowing}
        >
          {viewer.isFollowing ? messages.following : messages.follow}
        </Button>
      )}
      {person && !viewer.isOwner && (
        <ButtonLink to={`/compare/${person.handle}/${owner.handle}`} icon="compare">
          {messages.compare}
        </ButtonLink>
      )}
      <Button icon="share" onClick={() => setDialog('share')}>
        {messages.share}
      </Button>
      {!viewer.isOwner && (
        <div className={styles.more}>
          <Button icon="more" iconOnly popoverTarget={menuId}>
            {messages.more.label}
          </Button>
          <div id={menuId} popover="auto" className={styles.menu}>
            <Button look="plain" onClick={() => run(viewer.isMuted ? 'unmute' : 'mute')}>
              {viewer.isMuted ? messages.more.muted : messages.more.mute}
            </Button>
            <Button look="plain" onClick={() => run('block')}>
              {messages.more.block}
            </Button>
            <Button look="plain" icon="flag" onClick={() => setDialog('report')}>
              {messages.more.report}
            </Button>
          </div>
        </div>
      )}
      <Suspense>
        {dialog === 'share' && <ShareDialog rack={rack} onClose={close} />}
        {dialog === 'report' && <ReportDialog owner={owner} onClose={close} />}
      </Suspense>
    </div>
  );
}
