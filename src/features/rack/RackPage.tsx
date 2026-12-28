import { useSuspenseQuery } from '@tanstack/react-query';
import { useEffect, useId, useRef } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { browserApi } from '~/api/browser-client';
import type { Rack as RackData } from '~/api/contract/racks';
import { queries } from '~/api/queries';
import { useLateTitle } from '~/app/late-title';
import { useSession } from '~/app/session';
import { useSite } from '~/app/site';
import { Beside } from '~/components/Beside';
import { ButtonLink } from '~/components/Button';
import { Dialog } from '~/components/Dialog';
import { useMediaQuery } from '~/components/hydration';
import { State } from '~/components/Notice';
import { SavedCopy } from '~/components/SavedCopy';
import { Time } from '~/components/Time';
import { Racks } from './Racks';
import { RackActions } from './RackActions';
import { ChangeList, Panel, StoppedList } from './RackLists';
import styles from './RackPage.module.css';
import { Drawer, UnitDetails } from './UnitDetails';
import { HiddenNotice } from './HiddenNotice';
import { fetchWantButton } from './WantLater';
import { messages } from './messages';
import { itemKey } from './rack-item';

const parameter = 'app';

/** Past this many apps, a phone needs links to what comes after the rack. */
const longRack = 12;
/** Longer names get a smaller heading, so they do not fill the screen. */
const longName = 24;

/** Which unit is open lives in the address, so it can be shared and "back" closes it. */
function useOpenUnit() {
  const [search] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const openKey = search.get(parameter);

  const show = (key: string | null) => {
    // Read from the browser: after a quick second tap it is ahead of what this was drawn from.
    const next = new URLSearchParams(window.location.search);
    const replace = next.has(parameter);
    if (key) next.set(parameter, key);
    else next.delete(parameter);
    void navigate(
      { search: next.toString() },
      { replace, preventScrollReset: true, state: location.state as unknown },
    );
  };
  return { openKey, show };
}

export function RackPage({ handle, linkKey }: { handle: string; linkKey?: string }) {
  const { data: result } = useSuspenseQuery(queries.rack(browserApi, handle, linkKey));
  const rack = result.data;
  const { owner, items } = rack;
  const site = useSite();
  const signedOut = !useSession().person;
  useLateTitle(messages.title(owner.displayName, owner.handle));
  const now = Date.parse(site.renderedAt);
  const { openKey, show } = useOpenUnit();
  const open = items.find((item) => itemKey(item) === openKey) ?? null;
  const phone = useMediaQuery('(width < 48rem)');
  const detailsId = useId();
  const page = useRef<HTMLDivElement>(null);
  const opened = useRef(openKey);

  useEffect(fetchWantButton, []);

  // Beside the rack, focus follows the drawer out and goes back to its unit when it closes.
  useEffect(() => {
    const previous = opened.current;
    if (previous === openKey) return;
    opened.current = openKey;
    if (phone) {
      // The sheet gives focus back to its unit, unless the page opened with the sheet already up.
      if (openKey !== null || document.activeElement !== document.body) return;
    }
    const target = openKey
      ? page.current?.querySelector<HTMLElement>(`[id="${CSS.escape(detailsId)}"] h2`)
      : page.current?.querySelector<HTMLElement>(`[data-unit="${CSS.escape(previous ?? '')}"]`);
    target?.focus({ preventScroll: openKey === null });
  }, [openKey, phone, detailsId]);

  const details = open && <UnitDetails item={open} rack={rack} />;

  return (
    <div className={styles.page} data-open={open && !phone ? true : undefined} ref={page}>
      <header className={styles.who}>
        <Who rack={rack} linkKey={linkKey} />
      </header>
      <div className={styles.rack}>
        <SavedCopy savedAt={result.savedAt} />
        {items.length > longRack && (
          <p className={styles.jump}>
            <a href="#stopped">{messages.stopped.title}</a>
            <a href="#changes">{messages.changes.title}</a>
          </p>
        )}
        {items.some((item) => item.note) && <p className={styles.key}>{messages.lampKey}</p>}
        <Racks
          label={messages.rackLabel(owner.displayName, items.length)}
          items={items}
          hardware={rack.hardware}
          finish={rack.finish}
          openKey={open ? openKey : null}
          detailsId={detailsId}
          onToggle={(key) => show(key === openKey ? null : key)}
          now={now}
          linkKey={linkKey}
        />
        {items.length === 0 && <EmptyRack rack={rack} />}
        {/* After the rack, so that it never pushes down what they came to see. */}
        {signedOut && (
          <p className={styles.newcomer} data-print="hide">
            {messages.newcomer.what} <Link to="/">{messages.newcomer.make}</Link>
          </p>
        )}
      </div>
      {open && !phone && (
        <Beside className={styles.details} id="opened">
          <Drawer key={open.id} id={detailsId} title={open.app.name} onClose={() => show(null)}>
            {details}
          </Drawer>
        </Beside>
      )}
      {open && phone && (
        <Dialog shape="sheet" title={open.app.name} onClose={() => show(null)}>
          {details}
        </Dialog>
      )}
      <div className={styles.context}>
        <Panel id="stopped" title={messages.stopped.title}>
          <StoppedList stopped={rack.stopped} name={owner.displayName} />
        </Panel>
        <Panel id="changes" title={messages.changes.title}>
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
          <ButtonLink look="main" to="/my-homelab/add" icon="add">
            {text.add}
          </ButtonLink>
        )
      }
    >
      <p>{isOwner ? text.owner : text.visitor(rack.owner.displayName)}</p>
    </State>
  );
}

interface WhoProps {
  rack: RackData;
  linkKey: string | undefined;
}

function Who({ rack, linkKey }: WhoProps) {
  const { owner, viewer, items, followers, visibility } = rack;
  return (
    <>
      <hgroup className={styles.name}>
        <h1 data-long={owner.displayName.length > longName || undefined}>{owner.displayName}</h1>
        <p className={styles.handle}>@{owner.handle}</p>
      </hgroup>
      {owner.sample && <p className={styles.sample}>{messages.sample}</p>}
      {owner.bio && <p className={styles.bio}>{owner.bio}</p>}
      <p className={styles.stats}>
        <span>{messages.stats.apps(items.length)}</span>
        <span>{messages.stats.followers(followers)}</span>
        <span>
          {messages.stats.since} <Time iso={owner.joinedAt} format="month" />
        </span>
      </p>
      {viewer.isOwner && !rack.hidden && visibility === 'private' && <p>{messages.yoursPrivate}</p>}
      {viewer.isOwner && !rack.hidden && visibility === 'link' && <p>{messages.yoursLink}</p>}
      <HiddenNotice hidden={rack.hidden} />
      <RackActions rack={rack} linkKey={linkKey} />
    </>
  );
}
